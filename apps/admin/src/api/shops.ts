// Admin shop review (A1). Real API only (contract 1.8.0): GET /admin/shops, GET /admin/shops/{id}, POST /admin/shops/{id}/approve|reject.
import { apiFetch } from '../lib/api'

export type ShopStatus = 'pending' | 'approved' | 'rejected' | 'suspended'
export const SHOP_STATUSES: ShopStatus[] = ['pending', 'approved', 'rejected', 'suspended']

export type ShopPremium = { type: 'per_piece' | 'per_gram' | 'percent'; value: number }

export type AdminShop = {
  id: string
  owner_id: string
  name: string
  address: string
  phone: string
  latitude?: number | null
  longitude?: number | null
  license_path: string
  status: ShopStatus
  rejection_reason: string | null
  premium: ShopPremium | null
  created_at: string
}

export type AdminShopDetail = AdminShop & { license_url: string | null }

export const listShops = (status?: ShopStatus) =>
  apiFetch<AdminShop[]>(status ? `/admin/shops?status=${status}` : '/admin/shops')

export const getShop = (id: string) => apiFetch<AdminShopDetail>(`/admin/shops/${id}`)

export const approveShop = (id: string) => apiFetch<AdminShop>(`/admin/shops/${id}/approve`, { method: 'POST' })

export const rejectShop = (id: string, reason: string) =>
  apiFetch<AdminShop>(`/admin/shops/${id}/reject`, { method: 'POST', body: { reason } })

export const MAX_REJECT_REASON = 500

// Contract 1.11.0: an approved shop can be suspended (hidden from the Marketplace) and reinstated later.
export const suspendShop = (id: string, reason: string) =>
  apiFetch<AdminShop>(`/admin/shops/${id}/suspend`, { method: 'POST', body: { reason } })

export const reinstateShop = (id: string) => apiFetch<AdminShop>(`/admin/shops/${id}/reinstate`, { method: 'POST' })
