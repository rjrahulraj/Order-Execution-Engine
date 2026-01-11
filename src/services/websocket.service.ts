import { WebSocket } from 'ws';
import { OrderEvent } from '../types';

const subscriptions = new Map<string, Set<WebSocket>>();

export function subscribeToOrder(orderId: string, socket: WebSocket): void {
  if (!subscriptions.has(orderId)) {
    subscriptions.set(orderId, new Set());
  }
  subscriptions.get(orderId)!.add(socket);
  console.log(`[WS] Client subscribed to order ${orderId}`);
}

export function unsubscribeFromOrder(orderId: string, socket: WebSocket): void {
  const subs = subscriptions.get(orderId);
  if (subs) {
    subs.delete(socket);
    if (subs.size === 0) subscriptions.delete(orderId);
  }
}

export function unsubscribeAll(socket: WebSocket): void {
  for (const [orderId, subs] of subscriptions.entries()) {
    subs.delete(socket);
    if (subs.size === 0) subscriptions.delete(orderId);
  }
}

export function emitOrderEvent(event: OrderEvent): void {
  const subs = subscriptions.get(event.orderId);
  if (!subs || subs.size === 0) return;
  
  const message = JSON.stringify(event);
  for (const socket of subs) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(message);
    }
  }
  console.log(`[WS] Emitted ${event.status} for order ${event.orderId}`);
}
