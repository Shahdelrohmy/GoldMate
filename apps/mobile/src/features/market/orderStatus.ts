import type { OrderStatus } from '../../api/orders'

export const orderStatusTone = (s: OrderStatus): 'gold' | 'profit' | 'loss' =>
  s === 'completed' || s === 'ready' || s === 'paid' ? 'profit' : s === 'cancelled' || s === 'expired' ? 'loss' : 'gold'
