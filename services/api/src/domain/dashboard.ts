// Shop dashboard numbers (B8). Pure functions: no database, no HTTP, no clock.
// A sale = a QR invoice that a customer redeemed, counted on the day it was redeemed (Cairo time).

export type PieceType = 'coin' | 'bar' | 'jewelry'
export type Karat = 24 | 21 | 18

export type DashboardInvoice = {
  id: string
  piece_type: PieceType
  karat: Karat
  weight_g: number
  price_piasters: number
  product_id: string | null
  created_at: string
  expires_at: string
  used_at: string | null
}

export type SalesTotals = { count: number; weight_g: number; amount_piasters: number }
export type InvoiceStatus = 'redeemed' | 'pending' | 'expired'

const TIME_ZONE = 'Africa/Cairo'
const RECENT_LIMIT = 10
const TOP_PRODUCTS_LIMIT = 5

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** The Cairo calendar day of a moment, as YYYY-MM-DD. */
export function cairoDay(moment: Date | string): string {
  return dayFormat.format(typeof moment === 'string' ? new Date(moment) : moment)
}

export function emptyTotals(): SalesTotals {
  return { count: 0, weight_g: 0, amount_piasters: 0 }
}

/** Adds one sale. The weight is kept in whole milligrams while adding, so decimals never drift. */
function add(totals: SalesTotals, invoice: DashboardInvoice): SalesTotals {
  return {
    count: totals.count + 1,
    weight_g: (Math.round(totals.weight_g * 1000) + Math.round(invoice.weight_g * 1000)) / 1000,
    amount_piasters: totals.amount_piasters + invoice.price_piasters,
  }
}

export function invoiceStatus(invoice: DashboardInvoice, now: Date): InvoiceStatus {
  if (invoice.used_at !== null) return 'redeemed'
  return Date.parse(invoice.expires_at) > now.getTime() ? 'pending' : 'expired'
}

export function salesDashboard(invoices: readonly DashboardInvoice[], productNames: ReadonlyMap<string, string>, now: Date) {
  const today = cairoDay(now)
  const month = today.slice(0, 7)

  let todayTotals = emptyTotals()
  let monthTotals = emptyTotals()
  let allTime = emptyTotals()
  const byPieceType: Record<PieceType, SalesTotals> = { coin: emptyTotals(), bar: emptyTotals(), jewelry: emptyTotals() }
  const byKarat: Record<`${Karat}`, SalesTotals> = { '24': emptyTotals(), '21': emptyTotals(), '18': emptyTotals() }
  const soldPerProduct = new Map<string, number>()
  let unredeemed = 0

  for (const invoice of invoices) {
    if (invoice.used_at === null) {
      if (invoiceStatus(invoice, now) === 'pending') unredeemed++
      continue
    }
    const day = cairoDay(invoice.used_at)
    allTime = add(allTime, invoice)
    if (day === today) todayTotals = add(todayTotals, invoice)
    if (day.startsWith(month)) monthTotals = add(monthTotals, invoice)
    byPieceType[invoice.piece_type] = add(byPieceType[invoice.piece_type], invoice)
    byKarat[`${invoice.karat}`] = add(byKarat[`${invoice.karat}`], invoice)
    if (invoice.product_id !== null) soldPerProduct.set(invoice.product_id, (soldPerProduct.get(invoice.product_id) ?? 0) + 1)
  }

  // Most sold first, then the name. A product that was deleted has no name, so it is not listed.
  const top_products = [...soldPerProduct]
    .flatMap(([product_id, count]) => (productNames.has(product_id) ? [{ product_id, name: productNames.get(product_id)!, count }] : []))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, TOP_PRODUCTS_LIMIT)

  const recent_invoices = [...invoices]
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
    .slice(0, RECENT_LIMIT)
    .map((i) => ({
      id: i.id,
      piece_type: i.piece_type,
      karat: i.karat,
      weight_g: i.weight_g,
      price_piasters: i.price_piasters,
      status: invoiceStatus(i, now),
      created_at: i.created_at,
    }))

  return {
    today: todayTotals,
    month: monthTotals,
    all_time: allTime,
    by_piece_type: byPieceType,
    by_karat: byKarat,
    top_products,
    recent_invoices,
    unredeemed_count: unredeemed,
  }
}
