import { useMemo, useState } from 'react'
import { listInvoices, type InvoiceStatus } from '../api/moderation'
import { ListState } from '../components/ListState'
import { dateTime, egp } from '../lib/format'
import { useList } from '../lib/useList'
import { t, type StringKey } from '../strings'

const STATUSES: InvoiceStatus[] = ['redeemed', 'pending', 'expired']

export function InvoicesPage() {
  const { rows, failed, reload } = useList(listInvoices)
  const [status, setStatus] = useState<InvoiceStatus | ''>('')
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((i) => (!status || i.status === status) && (!q || i.shop.name.toLowerCase().includes(q)))
  }, [rows, status, query])
  const count = (s: InvoiceStatus) => rows?.filter((i) => i.status === s).length ?? 0
  const redeemedTotal = useMemo(() => visible.filter((i) => i.status === 'redeemed').reduce((sum, i) => sum + i.price_piasters, 0), [visible])

  return (
    <>
      <h1>{t('navInvoices')}</h1>
      <p className="muted">{t('invoicesIntro')}</p>
      <div className="tabs">
        <button className={status === '' ? 'tab on' : 'tab'} onClick={() => setStatus('')}>
          {t('tabAll')} <span className="tab-count">{rows?.length ?? 0}</span>
        </button>
        {STATUSES.map((s) => (
          <button key={s} className={status === s ? 'tab on' : 'tab'} onClick={() => setStatus(s)}>
            {t(`invoice_${s}` as StringKey)} <span className="tab-count">{count(s)}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <input className="search" type="search" placeholder={t('searchInvoices')} aria-label={t('searchInvoices')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="muted">{t('invoicesRedeemedTotal', { amount: egp(redeemedTotal) })}</span>
      </div>
      <ListState rows={rows ? visible : undefined} failed={failed} empty={t('noInvoices')} onRetry={reload}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('colShop')}</th>
                <th>{t('colPiece')}</th>
                <th>{t('colAmount')}</th>
                <th>{t('colStatus')}</th>
                <th>{t('colCreated')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((i) => (
                <tr key={i.id}>
                  <td>
                    <strong>{i.shop.name}</strong>
                  </td>
                  <td>
                    {t(`piece_${i.piece_type}` as StringKey)} · {i.karat}K · {i.weight_g} g
                  </td>
                  <td>{egp(i.price_piasters)}</td>
                  <td>
                    <span className={`badge ${i.status === 'redeemed' ? 'approved' : i.status === 'pending' ? 'pending' : 'rejected'}`}>{t(`invoice_${i.status}` as StringKey)}</span>
                  </td>
                  <td>{dateTime(i.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListState>
    </>
  )
}
