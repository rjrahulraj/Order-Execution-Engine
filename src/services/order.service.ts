import { v4 as uuidv4 } from 'uuid';
import { MarketOrderRequest, Order } from '../types';
import { saveOrder, getOrder } from '../db';
import { enqueueOrder } from './queue.service';
import { emitOrderEvent } from './websocket.service';

export async function createOrder(request: MarketOrderRequest): Promise<Order> {
  const order: Order = {
    orderId: uuidv4(),
    type: request.type,
    userId: request.userId,
    tokenIn: request.tokenIn,
    tokenOut: request.tokenOut,
    amountIn: request.amountIn,
    slippageTolerance: request.slippageTolerance,
    status: 'pending',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await saveOrder(order);
  console.log(`[Order] Created order ${order.orderId}`);

  emitOrderEvent({
    orderId: order.orderId,
    status: 'pending',
    message: 'Order queued for processing',
    timestamp: new Date().toISOString(),
  });

  enqueueOrder(order.orderId);

  return order;
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  return getOrder(orderId);
}
