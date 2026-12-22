import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getLatestPrice, type PriceSnapshot } from '../api/goldPrices'
import { getAdminStats, getPriceHistory, type AdminStats, type PriceHistory, type PriceRangeKey } from '../api/dashboard'
import { listRanges } from '../api/priceRanges'
import { listShops, SHOP_STATUSES, type AdminShop, type ShopStatus } from '../api/shops'
import { ColumnChart, DonutChart, HorizontalBars, LineChart } from '../components/charts'
import { dateTime, egp } from '../lib/format'
import { t, type StringKey } from '../strings'

const STATUS_COLOR: Record<ShopStatus, string> = {
  approved: 'var(--chart-2)',
  pending: 'var(--chart-1)',
  rejected: 'var(--chart-3)',
  suspended: 'var(--chart-4)',
}
const KARATS = [24, 21, 18] as const
const RANGES: PriceRangeKey[] = ['1W', '1M', '3M']

// Counts only: the Admin sees what the API already returns. No new endpoint, no business math.
function lastDays(shops: AdminShop[], days: number) {
  const out: { label: string; value: number }[] = []
  const today = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const key = d.toDateString()
    const value = shops.filter((s) => new Date(s.created_at).toDateString() === key).length
    out.push({ label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), value })
  }
  return out
}

export function DashboardPage() {
  const [shops, setShops] = useState<AdminShop[]>()
  const [snap, setSnap] = useState<PriceSnapshot | null>()
  const [rangeCount, setRangeCount] = useState<number>()
  const [failed, setFailed] = useState(false)
  const [karat, setKarat] = useState<24 | 21 | 18>(21)
  const [range, setRange] = useState<PriceRangeKey>('1M')
  const [history, setHistory] = useState<PriceHistory>()
  const [stats, setStats] = useState<AdminStats>()
  const [statsFailed, setStatsFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([listShops(), getLatestPrice(), listRanges(), getAdminStats()]).then(([s, p, r, st]) => {
      if (cancelled) return
      if (s.status === 'fulfilled') setShops(s.value)
      else setFailed(true)
      setSnap(p.status === 'fulfilled' ? p.value : null)
      if (r.status === 'fulfilled') setRangeCount(r.value.length)
      if (st.status === 'fulfilled') setStats(st.value)
      else setStatsFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    getPriceHistory(karat, range)
      .then((h) => {
        if (!cancelled) setHistory(h)
      })
      .catch(() => {
        if (!cancelled) setHistory({ karat, change_pct: null, points: [] })
      })
    return () => {
      cancelled = true
    }
  }, [karat, range])

  if (!shops && !failed) return <p className="muted">{t('loading')}</p>

  const all = shops ?? []
  const count = (status: ShopStatus) => all.filter((s) => s.status === status).length
  const pending = count('pending')
  const approved = count('approved')
  const approvedShops = all.filter((s) => s.status === 'approved')
  const premiumBars = [
    { label: t('premiumPerPiece'), value: approvedShops.filter((s) => s.premium?.type === 'per_piece').length },
    { label: t('premiumPerGram'), value: approvedShops.filter((s) => s.premium?.type === 'per_gram').length },
    { label: t('premiumPercent'), value: approvedShops.filter((s) => s.premium?.type === 'percent').length },
    { label: t('premiumNotSet'), value: approvedShops.filter((s) => !s.premium).length },
  ]
  const queue = all
    .filter((s) => s.status === 'pending')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5)
  const change = history?.change_pct ?? null
  const gram21 = snap?.gram_price_piasters['21']

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{t('dashTitle')}</h1>
          <p className="muted">{t('dashIntro')}</p>
        </div>
      </div>
      {failed ? <div className="notice">{t('dashLoadFailed')}</div> : null}
      {statsFailed ? <div className="notice">{t('statsLoadFailed')}</div> : null}

      <div className="kpis">
        <div className="kpi">
          <div className="kpi-label">{t('kpiShops')}</div>
          <div className="kpi-value">{all.length}</div>
        </div>
        <div className={pending > 0 ? 'kpi alert' : 'kpi'}>
          <div className="kpi-label">{t('kpiPending')}</div>
          <div className="kpi-value">{pending}</div>
          <Link className="link kpi-note" to="/shops">
            {t('kpiPendingNote')}
          </Link>
        </div>
        <div className="kpi good">
          <div className="kpi-label">{t('kpiApproved')}</div>
          <div className="kpi-value">{approved}</div>
          <div className="kpi-note">{t('kpiApprovedNote', { percent: all.length ? Math.round((approved / all.length) * 100) : 0 })}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t('kpiRanges')}</div>
          <div className="kpi-value">{rangeCount ?? '-'}</div>
          <div className="kpi-note">{t('kpiRangesNote')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t('kpiGold21')}</div>
          <div className="kpi-value">{gram21 !== undefined ? `${egp(gram21)}` : '-'}</div>
          <div className="kpi-note">{snap ? t('kpiGoldNote', { time: dateTime(snap.fetched_at) }) : t('kpiNoData')}</div>
        </div>
        {stats ? (
          <>
            <div className="kpi">
              <div className="kpi-label">{t('kpiUsers')}</div>
              <div className="kpi-value">{stats.users.total}</div>
              <div className="kpi-note up">{t('kpiUsersNote', { count: stats.users.new_last_7_days })}</div>
            </div>
            <div className="kpi good">
              <div className="kpi-label">{t('kpiSales')}</div>
              <div className="kpi-value">{egp(stats.sales.amount_piasters)}</div>
              <div className="kpi-note">{t('kpiSalesNote', { count: stats.sales.count })}</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">{t('kpiInvoices')}</div>
              <div className="kpi-value">{stats.invoices.issued}</div>
              <div className="kpi-note">{t('kpiInvoicesNote', { count: stats.invoices.redeemed })}</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">{t('kpiVault')}</div>
              <div className="kpi-value">{stats.catalog.vault_records}</div>
              <div className="kpi-note">{t('kpiVaultNote', { products: stats.catalog.products, reviews: stats.catalog.reviews })}</div>
            </div>
          </>
        ) : null}
      </div>

      <div className="grid-2">
        <section className="card panel">
          <h2>{t('chartShopsByStatus')}</h2>
          {all.length === 0 ? (
            <div className="empty">{t('chartNoShops')}</div>
          ) : (
            <DonutChart
              centerLabel={t('chartShopsTotal')}
              slices={SHOP_STATUSES.map((s) => ({ label: t(`status_${s}` as StringKey), value: count(s), color: STATUS_COLOR[s] }))}
            />
          )}
        </section>
        <section className="card panel">
          <h2>{t('chartPremiumTypes')}</h2>
          {approved === 0 ? <div className="empty">{t('chartNoShops')}</div> : <HorizontalBars bars={premiumBars} />}
        </section>
      </div>

      {stats ? (
        <div className="grid-2">
          <section className="card panel">
            <h2>{t('chartSalesByDay')}</h2>
            <ColumnChart bars={stats.sales_by_day.map((x) => ({ label: x.day.slice(5), value: Math.round(x.amount_piasters / 100) }))} color="var(--chart-2)" />
          </section>
          <section className="card panel">
            <h2>{t('chartInvoiceStatus')}</h2>
            <DonutChart
              centerLabel={t('chartInvoicesTotal')}
              slices={[
                { label: t('invoiceRedeemed'), value: stats.invoices.redeemed, color: 'var(--chart-2)' },
                { label: t('invoicePending'), value: stats.invoices.pending, color: 'var(--chart-1)' },
                { label: t('invoiceExpired'), value: stats.invoices.expired, color: 'var(--chart-4)' },
              ]}
            />
          </section>
        </div>
      ) : null}

      <section className="card panel" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="panel-head">
          <h2>{t('chartGoldPrice')}</h2>
          <div className="row">
            <div className="pills">
              {KARATS.map((k) => (
                <button key={k} className={k === karat ? 'pill on' : 'pill'} onClick={() => setKarat(k)}>
                  {t('chartKarat', { karat: k })}
                </button>
              ))}
            </div>
            <div className="pills">
              {RANGES.map((r) => (
                <button key={r} className={r === range ? 'pill on' : 'pill'} onClick={() => setRange(r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
        {history && history.points.length >= 2 ? (
          <>
            <LineChart
              points={history.points.map((p) => ({ label: new Date(p.at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), value: p.gram_price_piasters }))}
              format={(v) => egp(v)}
            />
            {change !== null ? <div className={change >= 0 ? 'kpi-note up' : 'kpi-note down'}>{t('changeInRange', { value: change })}</div> : null}
          </>
        ) : (
          <div className="empty">{t('chartNoPrice')}</div>
        )}
      </section>

      <div className="grid-2">
        <section className="card panel">
          <h2>{t('chartSignups')}</h2>
          <ColumnChart bars={lastDays(all, 14)} />
        </section>
        <section className="card panel">
          <div className="panel-head">
            <h2>{t('queueTitle')}</h2>
            <Link className="link" to="/shops">
              {t('queueOpen')}
            </Link>
          </div>
          {queue.length === 0 ? (
            <div className="empty">{t('queueEmpty')}</div>
          ) : (
            <ul className="queue">
              {queue.map((s) => (
                <li key={s.id}>
                  <span>{s.name}</span>
                  <span className="muted">{dateTime(s.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
