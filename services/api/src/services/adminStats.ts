import type { AdminStatsRepo } from '../db/adminStats.js'
import { invoiceStats } from '../domain/adminStats.js'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export async function getAdminStats(repo: AdminStatsRepo, now: Date) {
  const [counts, invoices] = await Promise.all([repo.counts(new Date(now.getTime() - WEEK_MS).toISOString()), repo.invoices()])
  const stats = invoiceStats(invoices, now)
  return {
    users: { total: counts.users.individuals + counts.users.shops + counts.users.admins, ...counts.users },
    shops: counts.shops,
    catalog: { products: counts.products, vault_records: counts.vault_records, reviews: counts.reviews },
    invoices: stats.invoices,
    sales: stats.sales,
    sales_by_day: stats.sales_by_day,
  }
}
