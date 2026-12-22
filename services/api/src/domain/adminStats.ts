// Platform numbers for the Admin dashboard. Pure functions: no database, no HTTP, no clock.
// A sale = a QR invoice that a customer redeemed, counted on the day it was redeemed (Cairo time).
import { cairoDay, emptyTotals, invoiceStatus, type DashboardInvoice, type SalesTotals } from './dashboard.js'

export const SALES_DAYS = 14

export type DaySales = { day: string; count: number; amount_piasters: number }

export type InvoiceStats = {
  invoices: { issued: number; redeemed: number; pending: number; expired: number }
  sales: SalesTotals
  sales_by_day: DaySales[]
}

/** The last `days` Cairo days ending today, oldest first, as YYYY-MM-DD. */
export function lastCairoDays(now: Date, days: number): string[] {
  const [y, m, d] = cairoDay(now).split('-').map(Number) as [number, number, number]
  const out: string[] = []
  for (let back = days - 1; back >= 0; back--) out.push(new Date(Date.UTC(y, m - 1, d - back)).toISOString().slice(0, 10))
  return out
}

export function invoiceStats(invoices: readonly DashboardInvoice[], now: Date, days = SALES_DAYS): InvoiceStats {
  const counts = { issued: invoices.length, redeemed: 0, pending: 0, expired: 0 }
  let sales = emptyTotals()
  const perDay = new Map<string, DaySales>(lastCairoDays(now, days).map((day) => [day, { day, count: 0, amount_piasters: 0 }]))

  for (const invoice of invoices) {
    const status = invoiceStatus(invoice, now)
    counts[status] += 1
    if (status !== 'redeemed' || invoice.used_at === null) continue
    // Weight is added in whole milligrams so decimals never drift.
    sales = {
      count: sales.count + 1,
      weight_g: (Math.round(sales.weight_g * 1000) + Math.round(invoice.weight_g * 1000)) / 1000,
      amount_piasters: sales.amount_piasters + invoice.price_piasters,
    }
    const bucket = perDay.get(cairoDay(invoice.used_at))
    if (bucket) {
      bucket.count += 1
      bucket.amount_piasters += invoice.price_piasters
    }
  }
  return { invoices: counts, sales, sales_by_day: [...perDay.values()] }
}
