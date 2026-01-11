export type OrderStatus = 
  | 'pending' 
  | 'routing' 
  | 'building' 
  | 'submitted' 
  | 'confirmed' 
  | 'failed';

export interface MarketOrderRequest {
  type: 'market';
  userId: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  slippageTolerance: number;
}

export interface Order {
  orderId: string;
  type: 'market';
  userId: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  slippageTolerance: number;
  status: OrderStatus;
  txHash?: string;
  executedPrice?: number;
  error?: string;
  selectedDex?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Quote {
  dex: string;
  price: number;
  fee: number;
  effectivePrice: number;
}

export interface OrderEvent {
  orderId: string;
  status: OrderStatus;
  message?: string;
  txHash?: string;
  executedPrice?: number;
  error?: string;
  timestamp: string;
}

export interface ExecuteSwapResult {
  txHash: string;
  executedPrice: number;
}
