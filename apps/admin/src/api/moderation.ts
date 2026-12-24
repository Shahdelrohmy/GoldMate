// Admin moderation lists (contract 1.11.0): users, invoices, reviews. Read only, except deleting an abusive review.
import { apiFetch } from '../lib/api'

export type AdminUser = { id: string; email: string | null; role: 'individual' | 'shop' | 'admin'; language: 'ar' | 'en'; created_at: string }

export type InvoiceStatus = 'redeemed' | 'pending' | 'expired'
export type AdminInvoice = {
  id: string
  shop: { id: string; name: string }
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: 24 | 21 | 18
  weight_g: number
  price_piasters: number
  created_at: string
  used_at: string | null
  status: InvoiceStatus
}

export type AdminReview = {
  id: string
  shop: { id: string; name: string }
  rating: number
  comment: string | null
  reply: string | null
  created_at: string
}

export const listUsers = () => apiFetch<AdminUser[]>('/admin/users?limit=500')
export const listInvoices = () => apiFetch<AdminInvoice[]>('/admin/invoices?limit=500')
export const listReviews = () => apiFetch<AdminReview[]>('/admin/reviews?limit=500')
export const deleteReview = (id: string) => apiFetch<void>(`/admin/reviews/${id}`, { method: 'DELETE' })
