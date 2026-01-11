import { config } from '../config';
import { Quote, ExecuteSwapResult, Order } from '../types';

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomVariation(base: number, pct: number): number {
  const variance = base * pct * (Math.random() * 2 - 1);
  return base + variance;
}

function jitter(ms: number): number {
  return ms + Math.random() * ms * 0.5;
}

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number,
  baseDelay: number
): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err as Error;
      if (attempt < maxRetries - 1) {
        const delay = jitter(baseDelay * Math.pow(2, attempt));
        console.log(`[Retry] Attempt ${attempt + 1} failed, retrying in ${Math.round(delay)}ms`);
        await sleep(delay);
      }
    }
  }
  throw lastError;
}

export class MockDexRouter {
  private simulateTransientFailure(): void {
    if (Math.random() < 0.15) {
      throw new Error('Transient network error');
    }
  }

  async getRaydiumQuote(tokenIn: string, tokenOut: string, amountIn: number): Promise<Quote> {
    return retryWithBackoff(async () => {
      await sleep(200);
      this.simulateTransientFailure();
      
      const basePrice = 100 + Math.random() * 50;
      const price = randomVariation(basePrice, 0.03);
      const fee = amountIn * 0.003;
      const effectivePrice = price * (1 - 0.003);
      
      console.log(`[Raydium] Quote: price=${price.toFixed(4)}, fee=${fee.toFixed(4)}`);
      return { dex: 'raydium', price, fee, effectivePrice };
    }, config.maxRetries, config.baseBackoffMs);
  }

  async getMeteoraQuote(tokenIn: string, tokenOut: string, amountIn: number): Promise<Quote> {
    return retryWithBackoff(async () => {
      await sleep(200);
      this.simulateTransientFailure();
      
      const basePrice = 100 + Math.random() * 50;
      const price = randomVariation(basePrice, 0.05);
      const fee = amountIn * 0.0025;
      const effectivePrice = price * (1 - 0.0025);
      
      console.log(`[Meteora] Quote: price=${price.toFixed(4)}, fee=${fee.toFixed(4)}`);
      return { dex: 'meteora', price, fee, effectivePrice };
    }, config.maxRetries, config.baseBackoffMs);
  }

  async getBestQuote(tokenIn: string, tokenOut: string, amountIn: number): Promise<Quote> {
    const [raydium, meteora] = await Promise.all([
      this.getRaydiumQuote(tokenIn, tokenOut, amountIn),
      this.getMeteoraQuote(tokenIn, tokenOut, amountIn),
    ]);

    const best = raydium.effectivePrice > meteora.effectivePrice ? raydium : meteora;
    console.log(`[Router] Best DEX: ${best.dex} (effective price: ${best.effectivePrice.toFixed(4)})`);
    return best;
  }

  async executeSwap(dex: string, order: Order): Promise<ExecuteSwapResult> {
    return retryWithBackoff(async () => {
      const execTime = 2000 + Math.random() * 1000;
      await sleep(execTime);
      this.simulateTransientFailure();
      
      const txHash = `0x${Array.from({ length: 64 }, () => 
        Math.floor(Math.random() * 16).toString(16)).join('')}`;
      const executedPrice = randomVariation(100, 0.02);
      
      console.log(`[${dex}] Swap executed: txHash=${txHash.slice(0, 16)}..., price=${executedPrice.toFixed(4)}`);
      return { txHash, executedPrice };
    }, config.maxRetries, config.baseBackoffMs);
  }
}

export const mockDexRouter = new MockDexRouter();
