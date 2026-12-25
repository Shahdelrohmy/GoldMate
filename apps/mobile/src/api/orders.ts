// F-22: online orders with a SANDBOX payment (no real money). Shapes follow contracts/openapi.yaml 1.12.0.
// The Backend locks the price and decides every status: the app only shows it.
import { apiFetch } from './client'

export type OrderStatus = 'awaiting_payment' | 'paid' | 'ready' | 'completed' | 'cancelled' | 'expired'

export type Order = {
  id: string
  shop: { id: string; name: string }
  product_name: string
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: 24 | 21 | 18
  weight_g: number
  price_piasters: number
  status: OrderStatus
  lock_expires_at: string
  paid_at: string | null
  created_at: string
}

/** What the shop sees: a guest's name and phone are shown to the shop only. */
export type ShopOrder = Order & { customer: { type: 'app' | 'guest'; name: string | null; phone: string | null } }

export type Simulate = 'success' | 'declined'

export const createOrder = (productId: string) => apiFetch<Order>('/orders', { method: 'POST', body: { product_id: productId } })
export const getMyOrders = () => apiFetch<Order[]>('/orders')
export const payOrder = (id: string, simulate: Simulate) => apiFetch<Order>(`/orders/${id}/pay`, { method: 'POST', body: { simulate } })
export const cancelOrder = (id: string) => apiFetch<Order>(`/orders/${id}/cancel`, { method: 'POST' })
export const getShopOrders = () => apiFetch<ShopOrder[]>('/shops/me/orders')
export const setShopOrderStatus = (id: string, status: 'ready' | 'completed') =>
  apiFetch<ShopOrder>(`/shops/me/orders/${id}/status`, { method: 'POST', body: { status } })
