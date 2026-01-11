import { buildApp } from './app';
import { config } from './config';
import { initDb } from './db';
import { initQueue, closeQueue } from './services/queue.service';

async function main(): Promise<void> {
  console.log('═══════════════════════════════════════════════════════');
  console.log('       Order Execution Engine Starting...');
  console.log('═══════════════════════════════════════════════════════');

  await initDb();
  await initQueue();

  const app = await buildApp();

  const shutdown = async () => {
    console.log('\n[Server] Shutting down...');
    await closeQueue();
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  try {
    await app.listen({ port: config.port, host: '0.0.0.0' });
    console.log('═══════════════════════════════════════════════════════');
    console.log(`Server running at http://localhost:${config.port}`);
    console.log(`WebSocket at ws://localhost:${config.port}/ws/orders`);
    console.log(`Health check at http://localhost:${config.port}/health`);
    console.log('═══════════════════════════════════════════════════════');
  } catch (err) {
    console.error('[Server] Failed to start:', err);
    process.exit(1);
  }
}

main();
