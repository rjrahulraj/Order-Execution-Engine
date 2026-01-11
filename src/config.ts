import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  redisUrl: process.env.REDIS_URL || '',
  databaseUrl: process.env.DATABASE_URL || '',
  queueConcurrency: parseInt(process.env.QUEUE_CONCURRENCY || '10', 10),
  maxRetries: parseInt(process.env.MAX_RETRIES || '3', 10),
  baseBackoffMs: parseInt(process.env.BASE_BACKOFF_MS || '200', 10),
  pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '5000', 10),
  wsHeartbeatMs: parseInt(process.env.WS_HEARTBEAT_MS || '30000', 10),
};
