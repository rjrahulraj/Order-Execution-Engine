# Order Execution Engine

A minimal Market Order execution engine with mock DEX routing, WebSocket lifecycle streaming, and queue-based processing.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Order Execution Engine                          │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│   ┌──────────┐    ┌─────────────┐    ┌──────────────────────────────┐  │
│   │  Client  │───▶│   Fastify   │───▶│      Order Controller        │  │
│   │          │    │   Server    │    │  - Validate request          │  │
│   └──────────┘    └─────────────┘    │  - Create order              │  │
│        │                             │  - Return orderId + wsUrl    │  │
│        │                             └──────────────────────────────┘  │
│        │                                          │                    │
│        │                                          ▼                    │
│        │              ┌───────────────────────────────────────────┐    │
│        │              │            Queue Service                  │    │
│        │              │  ┌─────────────┐   ┌─────────────────┐   │    │
│        │              │  │   BullMQ    │ OR│  In-Memory FIFO │   │    │
│        │              │  │  + Redis    │   │      Queue      │   │    │
│        │              │  └─────────────┘   └─────────────────┘   │    │
│        │              │         Concurrency: 10 workers          │    │
│        │              └───────────────────────────────────────────┘    │
│        │                                          │                    │
│        ▼                                          ▼                    │
│   ┌──────────┐              ┌──────────────────────────────────────┐   │
│   │WebSocket │◀─────────────│          Order Processor             │   │
│   │ /ws/     │   Events     │                                      │   │
│   │ orders   │              │  pending → routing → building →      │   │
│   └──────────┘              │  submitted → confirmed/failed        │   │
│                             └──────────────────────────────────────┘   │
│                                          │                             │
│                                          ▼                             │
│                  ┌────────────────────────────────────────────┐        │
│                  │           Mock DEX Router                  │        │
│                  │  ┌──────────────┐  ┌──────────────┐       │        │
│                  │  │   Raydium    │  │   Meteora    │       │        │
│                  │  │    Quote     │  │    Quote     │       │        │
│                  │  └──────────────┘  └──────────────┘       │        │
│                  │         Compare & Route to Best DEX       │        │
│                  └────────────────────────────────────────────┘        │
│                                          │                             │
│                                          ▼                             │
│                  ┌────────────────────────────────────────────┐        │
│                  │           Persistence Layer                │        │
│                  │  ┌──────────────┐  ┌──────────────┐       │        │
│                  │  │  PostgreSQL  │OR│  In-Memory   │       │        │
│                  │  │    (pg)      │  │     Map      │       │        │
│                  │  └──────────────┘  └──────────────┘       │        │
│                  └────────────────────────────────────────────┘        │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

## Why Market Order?

**Market Order was chosen because it demonstrates immediate DEX routing and complete lifecycle updates without requiring order book monitoring or price target tracking.** To extend to Limit Orders, add a price target field and a polling loop that checks quotes until the target is met; for Sniper Orders, integrate token launch detection via websocket subscriptions to Solana programs and trigger execution on new pool creation events.

## Design Decisions

| Decision | Rationale |
|----------|-----------|
| Mock DEX Router | Deterministic demos without wallet keys; swap for real SDKs in production |
| In-memory fallbacks | Zero-dependency local runs for reviewers |
| BullMQ + Redis | Production-grade queue with retries; falls back to FIFO for simplicity |
| WebSocket per-order subscriptions | Efficient updates; clients subscribe only to orders they care about |
| Exponential backoff with jitter | Prevents thundering herd on transient failures |

## Throughput Assumptions

- **Concurrency:** 10 workers (configurable via `QUEUE_CONCURRENCY`)
- **Average execution time:** ~3 seconds per order (quote fetching + swap simulation)
- **Theoretical throughput:** 10 workers × 20 orders/min = **~200 orders/minute**
- **Conservative estimate:** ~100 orders/minute accounting for retries and variance

## Installation & Running

### Prerequisites
- Node.js 18+ 
- (Optional) Redis for production queue
- (Optional) PostgreSQL for persistent storage

### Quick Start (In-Memory Mode)

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Build TypeScript
npm run build

# Start server
npm start
```

Or for development:
```bash
npm run dev
```

### With Redis & PostgreSQL

```bash
# Set environment variables in .env
REDIS_URL=redis://localhost:6379
DATABASE_URL=postgresql://user:pass@localhost:5432/orders

npm run build
npm start
```

## API Documentation

### Health Check
```bash
GET /health

# Response
{"status":"ok","timestamp":"2025-01-11T10:00:00.000Z"}
```

### Execute Order
```bash
POST /api/orders/execute
Content-Type: application/json

{
  "type": "market",
  "userId": "user123",
  "tokenIn": "SOL",
  "tokenOut": "USDC",
  "amountIn": 1000000000,
  "slippageTolerance": 0.01
}

# Response (201)
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "wsUrl": "ws://localhost:3000/ws/orders"
}
```

### Get Order
```bash
GET /api/orders/:orderId

# Response
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "type": "market",
  "userId": "user123",
  "tokenIn": "SOL",
  "tokenOut": "USDC",
  "amountIn": 1000000000,
  "slippageTolerance": 0.01,
  "status": "confirmed",
  "txHash": "0x1234...abcd",
  "executedPrice": 102.45,
  "selectedDex": "raydium",
  "createdAt": "2025-01-11T10:00:00.000Z",
  "updatedAt": "2025-01-11T10:00:05.000Z"
}
```

## WebSocket Usage

### Connect and Subscribe

**Using wscat:**
```bash
# Install wscat
npm install -g wscat

# Connect
wscat -c ws://localhost:3000/ws/orders

# Subscribe to order updates
> {"event":"subscribe","orderId":"550e8400-e29b-41d4-a716-446655440000"}
```

**Using browser console:**
```javascript
const ws = new WebSocket('ws://localhost:3000/ws/orders');

ws.onopen = () => {
  // Subscribe to an order
  ws.send(JSON.stringify({
    event: 'subscribe',
    orderId: '550e8400-e29b-41d4-a716-446655440000'
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Order update:', data);
};
```

### Event Format

```json
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "confirmed",
  "message": "Order confirmed",
  "txHash": "0x1234567890abcdef...",
  "executedPrice": 102.45,
  "timestamp": "2025-01-11T10:00:05.000Z"
}
```

### Status Flow

```
pending → routing → building → submitted → confirmed
                                         ↘ failed
```

| Status | Description |
|--------|-------------|
| `pending` | Order queued for processing |
| `routing` | Comparing DEX quotes |
| `building` | Preparing transaction details |
| `submitted` | Transaction sent for execution |
| `confirmed` | Swap successful (includes txHash, executedPrice) |
| `failed` | Execution failed (includes error message) |

## Example: Full Flow

```bash
# Terminal 1: Start server
npm run dev

# Terminal 2: Connect WebSocket
wscat -c ws://localhost:3000/ws/orders

# Terminal 3: Submit order
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{
    "type": "market",
    "userId": "user123",
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 1000000000,
    "slippageTolerance": 0.01
  }'

# Copy orderId from response, then in Terminal 2:
> {"event":"subscribe","orderId":"<paste-order-id>"}

# Watch lifecycle events stream in Terminal 2
```

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | HTTP server port |
| `REDIS_URL` | (empty) | Redis connection string; empty = in-memory queue |
| `DATABASE_URL` | (empty) | PostgreSQL connection string; empty = in-memory store |
| `QUEUE_CONCURRENCY` | 10 | Max concurrent order processors |
| `MAX_RETRIES` | 3 | Retry attempts for failed operations |
| `BASE_BACKOFF_MS` | 200 | Base delay for exponential backoff |
| `WS_HEARTBEAT_MS` | 30000 | WebSocket ping interval |

## Request Body Fields

| Field | Type | Description |
|-------|------|-------------|
| `type` | string | Must be `"market"` |
| `userId` | string | User identifier |
| `tokenIn` | string | Input token (e.g., "SOL") |
| `tokenOut` | string | Output token mint or symbol |
| `amountIn` | number | Amount in smallest units (lamports for SOL) |
| `slippageTolerance` | number | Max slippage as fraction (0.01 = 1%) |

## Production Considerations

- Replace `MockDexRouter` with real Raydium/Meteora SDK integrations
- Add wallet signing for actual transaction submission
- Implement proper transaction monitoring for confirmation
- Add authentication/authorization middleware
- Set up proper logging infrastructure
- Configure Redis and PostgreSQL for persistence
