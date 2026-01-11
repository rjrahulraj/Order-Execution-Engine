import { Pool } from 'pg';
import { config } from '../config';
import { Order } from '../types';

let pool: Pool | null = null;
const inMemoryStore = new Map<string, Order>();

export async function initDb(): Promise<void> {
  if (config.databaseUrl) {
    try {
      pool = new Pool({ connectionString: config.databaseUrl });
      await pool.query(`
        CREATE TABLE IF NOT EXISTS orders (
          order_id VARCHAR(36) PRIMARY KEY,
          type VARCHAR(20) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          token_in VARCHAR(50) NOT NULL,
          token_out VARCHAR(50) NOT NULL,
          amount_in NUMERIC NOT NULL,
          slippage_tolerance NUMERIC NOT NULL,
          status VARCHAR(20) NOT NULL,
          tx_hash VARCHAR(255),
          executed_price NUMERIC,
          error TEXT,
          selected_dex VARCHAR(50),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      console.log('[DB] PostgreSQL connected and orders table ready');
    } catch (err) {
      console.log('[DB] PostgreSQL unavailable, using in-memory store');
      pool = null;
    }
  } else {
    console.log('[DB] No DATABASE_URL, using in-memory store');
  }
}

export async function saveOrder(order: Order): Promise<void> {
  if (pool) {
    await pool.query(
      `INSERT INTO orders (order_id, type, user_id, token_in, token_out, amount_in, slippage_tolerance, status, tx_hash, executed_price, error, selected_dex, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (order_id) DO UPDATE SET
         status = $8, tx_hash = $9, executed_price = $10, error = $11, selected_dex = $12, updated_at = $14`,
      [
        order.orderId, order.type, order.userId, order.tokenIn, order.tokenOut,
        order.amountIn, order.slippageTolerance, order.status, order.txHash || null,
        order.executedPrice || null, order.error || null, order.selectedDex || null,
        order.createdAt, order.updatedAt
      ]
    );
  } else {
    inMemoryStore.set(order.orderId, { ...order });
  }
}

export async function getOrder(orderId: string): Promise<Order | null> {
  if (pool) {
    const res = await pool.query('SELECT * FROM orders WHERE order_id = $1', [orderId]);
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      orderId: row.order_id,
      type: row.type,
      userId: row.user_id,
      tokenIn: row.token_in,
      tokenOut: row.token_out,
      amountIn: parseFloat(row.amount_in),
      slippageTolerance: parseFloat(row.slippage_tolerance),
      status: row.status,
      txHash: row.tx_hash,
      executedPrice: row.executed_price ? parseFloat(row.executed_price) : undefined,
      error: row.error,
      selectedDex: row.selected_dex,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } else {
    return inMemoryStore.get(orderId) || null;
  }
}

export async function updateOrder(orderId: string, updates: Partial<Order>): Promise<void> {
  const existing = await getOrder(orderId);
  if (!existing) return;
  const updated: Order = { ...existing, ...updates, updatedAt: new Date() };
  await saveOrder(updated);
}
