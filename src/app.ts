import Fastify, { FastifyInstance } from 'fastify';
import websocket from '@fastify/websocket';
import { WebSocket } from 'ws';
import { ordersRoutes } from './routes/orders.route';
import { subscribeToOrder, unsubscribeAll } from './services/websocket.service';
import { config } from './config';

export async function buildApp(): Promise<FastifyInstance> {
  const fastify = Fastify({ logger: false });

  await fastify.register(websocket);

  fastify.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  await fastify.register(ordersRoutes);

  fastify.register(async function (fastify) {
    fastify.get('/ws/orders', { websocket: true }, (connection, req) => {
      const socket = connection.socket;
      console.log('[WS] Client connected');

      const heartbeatInterval = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.ping();
        }
      }, config.wsHeartbeatMs);

      socket.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          
          if (message.event === 'subscribe' && message.orderId) {
            subscribeToOrder(message.orderId, socket);
            socket.send(JSON.stringify({
              event: 'subscribed',
              orderId: message.orderId,
              timestamp: new Date().toISOString(),
            }));
          }
        } catch (err) {
          socket.send(JSON.stringify({ error: 'Invalid message format' }));
        }
      });

      socket.on('close', () => {
        console.log('[WS] Client disconnected');
        clearInterval(heartbeatInterval);
        unsubscribeAll(socket);
      });

      socket.on('error', (err: Error) => {
        console.log('[WS] Socket error:', err.message);
        clearInterval(heartbeatInterval);
        unsubscribeAll(socket);
      });
    });
  });

  return fastify;
}
