import { FastifyInstance } from 'fastify';
import { executeOrder, getOrder } from '../controllers/orders.controller';

export async function ordersRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/api/orders/execute', executeOrder);
  fastify.get('/api/orders/:orderId', getOrder);
}
