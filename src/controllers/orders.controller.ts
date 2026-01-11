import { FastifyRequest, FastifyReply } from 'fastify';
import { MarketOrderRequest } from '../types';
import { createOrder, getOrderById } from '../services/order.service';
import { config } from '../config';

interface ExecuteBody {
  type: string;
  userId: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  slippageTolerance: number;
}

interface OrderParams {
  orderId: string;
}

function validateOrderRequest(body: ExecuteBody): string | null {
  if (body.type !== 'market') {
    return 'type must be "market"';
  }
  if (!body.userId || typeof body.userId !== 'string') {
    return 'userId is required and must be a string';
  }
  if (!body.tokenIn || typeof body.tokenIn !== 'string') {
    return 'tokenIn is required and must be a string';
  }
  if (!body.tokenOut || typeof body.tokenOut !== 'string') {
    return 'tokenOut is required and must be a string';
  }
  if (typeof body.amountIn !== 'number' || body.amountIn <= 0) {
    return 'amountIn must be a positive number';
  }
  if (typeof body.slippageTolerance !== 'number' || body.slippageTolerance < 0 || body.slippageTolerance > 1) {
    return 'slippageTolerance must be a number between 0 and 1';
  }
  return null;
}

export async function executeOrder(
  request: FastifyRequest<{ Body: ExecuteBody }>,
  reply: FastifyReply
): Promise<void> {
  const validationError = validateOrderRequest(request.body);
  if (validationError) {
    reply.status(400).send({ error: validationError });
    return;
  }

  const orderRequest: MarketOrderRequest = {
    type: 'market',
    userId: request.body.userId,
    tokenIn: request.body.tokenIn,
    tokenOut: request.body.tokenOut,
    amountIn: request.body.amountIn,
    slippageTolerance: request.body.slippageTolerance,
  };

  const order = await createOrder(orderRequest);

  const host = request.headers.host || `localhost:${config.port}`;
  const wsUrl = `ws://${host}/ws/orders`;

  reply.status(201).send({
    orderId: order.orderId,
    wsUrl,
  });
}

export async function getOrder(
  request: FastifyRequest<{ Params: OrderParams }>,
  reply: FastifyReply
): Promise<void> {
  const { orderId } = request.params;
  const order = await getOrderById(orderId);

  if (!order) {
    reply.status(404).send({ error: 'Order not found' });
    return;
  }

  reply.send(order);
}
