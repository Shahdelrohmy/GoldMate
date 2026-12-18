// M2 (W4): the shop issues a digital invoice with a one-time QR token (F-20, S6). Approved shop only. Not a tax invoice.
// Shape follows contracts/openapi.yaml 1.8.0 (POST /shops/me/invoices). The token is shown ONLY as a QR: never logged or stored.
import type { Karat, PieceType } from '../types'
import { apiFetch } from './client'

export type ShopInvoiceInput = {
  piece_type: PieceType
  karat: Karat
  weight_g: number
  /** Total including the making charge, whole piasters. */
  price_piasters: number
  making_charge_piasters?: number | null
  /** Optional: the catalog product that was sold (must be mine). */
  product_id?: string | null
}
export type ShopInvoice = { id: string; token: string; expires_at: string }

export const createMyInvoice = (body: ShopInvoiceInput) => apiFetch<ShopInvoice>('/shops/me/invoices', { method: 'POST', body })
