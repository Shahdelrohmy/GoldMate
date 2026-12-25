// AI-02: smart notifications. `data` holds numbers only; the app writes the sentence in the user's language.
// Price alerts are anomaly detection on past prices: never a prediction and never buy/sell advice.
import { apiFetch } from './client'

export type NotificationKind = 'price_spike' | 'price_drop' | 'order_update' | 'review_reply' | 'strong_deal'

export type AppNotification = {
  id: string
  kind: NotificationKind
  data: Record<string, unknown>
  created_at: string
  read: boolean
}

export type NotificationList = { unread_count: number; items: AppNotification[] }

export const getNotifications = () => apiFetch<NotificationList>('/notifications')
export const markNotificationsRead = (id?: string) => apiFetch<{ ok: boolean }>('/notifications/read', { method: 'POST', body: id ? { id } : {} })
