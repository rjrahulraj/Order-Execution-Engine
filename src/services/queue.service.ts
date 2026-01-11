import { Queue, Worker, Job } from 'bullmq';
import { config } from '../config';
import { Order, OrderStatus } from '../types';
import { updateOrder, getOrder } from '../db';
import { emitOrderEvent } from './websocket.service';
import { mockDexRouter } from './mockDexRouter';

type InMemoryJob = { orderId: string; resolve: () => void };
const inMemoryQueue: InMemoryJob[] = [];
let inMemoryProcessing = 0;

let bullQueue: Queue | null = null;
let bullWorker: Worker | null = null;

function emitStatus(orderId: string, status: OrderStatus, extra: Record<string, unknown> = {}): void {
  emitOrderEvent({
    orderId,
    status,
    timestamp: new Date().toISOString(),
    ...extra,
  });
}

async function processOrder(orderId: string): Promise<void> {
  console.log(`[Queue] Processing order ${orderId}`);
  
  try {
    await updateOrder(orderId, { status: 'routing' });
    emitStatus(orderId, 'routing', { message: 'Comparing DEX quotes' });

    const order = await getOrder(orderId);
    if (!order) throw new Error('Order not found');

    const bestQuote = await mockDexRouter.getBestQuote(
      order.tokenIn,
      order.tokenOut,
      order.amountIn
    );

    await updateOrder(orderId, { status: 'building', selectedDex: bestQuote.dex });
    emitStatus(orderId, 'building', { message: `Building tx for ${bestQuote.dex}` });

    await updateOrder(orderId, { status: 'submitted' });
    emitStatus(orderId, 'submitted', { message: 'Transaction submitted' });

    const result = await mockDexRouter.executeSwap(bestQuote.dex, order);

    await updateOrder(orderId, {
      status: 'confirmed',
      txHash: result.txHash,
      executedPrice: result.executedPrice,
    });
    emitStatus(orderId, 'confirmed', {
      message: 'Order confirmed',
      txHash: result.txHash,
      executedPrice: result.executedPrice,
    });

    console.log(`[Queue] Order ${orderId} confirmed`);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown error';
    await updateOrder(orderId, { status: 'failed', error: errorMsg });
    emitStatus(orderId, 'failed', { error: errorMsg });
    console.log(`[Queue] Order ${orderId} failed: ${errorMsg}`);
  }
}

async function processInMemoryQueue(): Promise<void> {
  while (inMemoryQueue.length > 0 && inMemoryProcessing < config.queueConcurrency) {
    const job = inMemoryQueue.shift();
    if (!job) break;
    
    inMemoryProcessing++;
    processOrder(job.orderId)
      .finally(() => {
        inMemoryProcessing--;
        job.resolve();
        processInMemoryQueue();
      });
  }
}

export async function initQueue(): Promise<void> {
  if (config.redisUrl) {
    try {
      const connectionOpts = { connection: { url: config.redisUrl, maxRetriesPerRequest: null } };
      
      bullQueue = new Queue('orders', connectionOpts);
      
      bullWorker = new Worker(
        'orders',
        async (job: Job) => {
          await processOrder(job.data.orderId);
        },
        {
          ...connectionOpts,
          concurrency: config.queueConcurrency,
        }
      );

      bullWorker.on('failed', (job, err) => {
        console.log(`[BullMQ] Job ${job?.id} failed: ${err.message}`);
      });

      console.log('[Queue] BullMQ + Redis initialized');
    } catch (err) {
      console.log('[Queue] Redis unavailable, using in-memory queue');
      bullQueue = null;
      bullWorker = null;
    }
  } else {
    console.log('[Queue] No REDIS_URL, using in-memory queue');
  }
}

export async function enqueueOrder(orderId: string): Promise<void> {
  console.log(`[Queue] Enqueueing order ${orderId}`);
  
  if (bullQueue) {
    await bullQueue.add('execute', { orderId }, {
      attempts: config.maxRetries,
      backoff: {
        type: 'exponential',
        delay: config.baseBackoffMs,
      },
    });
  } else {
    await new Promise<void>((resolve) => {
      inMemoryQueue.push({ orderId, resolve });
      processInMemoryQueue();
    });
  }
}

export async function closeQueue(): Promise<void> {
  if (bullWorker) await bullWorker.close();
  if (bullQueue) await bullQueue.close();
}
