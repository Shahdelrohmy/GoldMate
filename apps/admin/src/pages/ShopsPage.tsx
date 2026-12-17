import { useEffect, useState } from 'react'
import { ApiError } from '../lib/api'
import { dateTime } from '../lib/format'
import {
  approveShop,
  getShop,
  listShops,
  MAX_REJECT_REASON,
  rejectShop,
  SHOP_STATUSES,
  type AdminShop,
  type AdminShopDetail,
  type ShopStatus,
} from '../api/shops'
import { t, type StringKey } from '../strings'

const statusLabel = (s: ShopStatus) => t(`status_${s}` as StringKey)

function ShopDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [shop, setShop] = useState<AdminShopDetail>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')

  const [attempt, setAttempt] = useState(0)
  const reload = () => setAttempt((n) => n + 1)

  // The parent renders <ShopDetail key={id}>, so all state starts fresh for each shop.
  useEffect(() => {
    let cancelled = false
    getShop(id)
      .then((row) => {
        if (!cancelled) {
          setShop(row)
          setFailed(false)
        }
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  async function act(run: () => Promise<unknown>) {
    setBusy(true)
    setError(undefined)
    try {
      await run()
      setRejecting(false)
      setReason('')
      reload()
      onChanged()
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? t('shopNotPending') : t('actionFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (failed)
    return (
      <div className="card">
        <p className="error">{t('loadShopFailed')}</p>
        <button className="btn" onClick={reload}>
          {t('retry')}
        </button>
      </div>
    )
  if (!shop) return <p className="muted">{t('loading')}</p>

  const trimmed = reason.trim()
  const reasonValid = trimmed.length > 0 && trimmed.length <= MAX_REJECT_REASON
  const hasLocation = shop.latitude != null && shop.longitude != null

  return (
    <div className="card">
      <h2>{shop.name}</h2>
      <dl className="details">
        <dt>{t('colStatus')}</dt>
        <dd>
          <span className={`badge ${shop.status}`}>{statusLabel(shop.status)}</span>
        </dd>
        <dt>{t('shopAddress')}</dt>
        <dd>{shop.address}</dd>
        <dt>{t('shopPhone')}</dt>
        <dd>{shop.phone}</dd>
        <dt>{t('shopLocation')}</dt>
        <dd>{hasLocation ? `${shop.latitude}, ${shop.longitude}` : t('shopNoLocation')}</dd>
        <dt>{t('colCreated')}</dt>
        <dd>{dateTime(shop.created_at)}</dd>
        {shop.rejection_reason ? (
          <>
            <dt>{t('shopRejectionReason')}</dt>
            <dd>{shop.rejection_reason}</dd>
          </>
        ) : null}
      </dl>

      <h3>{t('shopLicense')}</h3>
      {shop.license_url ? (
        <>
          <img className="license" src={shop.license_url} alt={t('shopLicense')} />
          <p className="help">{t('licenseExpires')}</p>
        </>
      ) : (
        <p className="muted">{t('licenseMissing')}</p>
      )}

      {error ? <p className="error">{error}</p> : null}

      {shop.status === 'pending' ? (
        rejecting ? (
          <div className="field">
            <label htmlFor="reject-reason">{t('rejectReasonLabel')}</label>
            <textarea id="reject-reason" rows={3} maxLength={MAX_REJECT_REASON} value={reason} onChange={(e) => setReason(e.target.value)} />
            <span className="help">{t('rejectReasonHelp', { max: MAX_REJECT_REASON })}</span>
            <div className="row">
              <button
                className="btn danger"
                disabled={!reasonValid || busy}
                onClick={() => {
                  if (window.confirm(t('confirmReject', { name: shop.name }))) void act(() => rejectShop(shop.id, trimmed))
                }}
              >
                {t('confirmRejectButton')}
              </button>
              <button className="btn secondary" disabled={busy} onClick={() => setRejecting(false)}>
                {t('cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t('confirmApprove', { name: shop.name }))) void act(() => approveShop(shop.id))
              }}
            >
              {t('approve')}
            </button>
            <button className="btn secondary" disabled={busy} onClick={() => setRejecting(true)}>
              {t('reject')}
            </button>
          </div>
        )
      ) : null}
    </div>
  )
}

export function ShopsPage() {
  const [filter, setFilter] = useState<ShopStatus | ''>('pending')
  const [shops, setShops] = useState<AdminShop[]>()
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    listShops(filter || undefined)
      .then((rows) => {
        if (!cancelled) {
          setShops(rows)
          setFailed(false)
        }
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [filter, attempt])

  return (
    <>
      <h1>{t('navShops')}</h1>
      <div className="row toolbar">
        <label htmlFor="status-filter">{t('colStatus')}</label>
        <select id="status-filter" value={filter} onChange={(e) => {
            setFilter(e.target.value as ShopStatus | '')
            setShops(undefined)
          }}>
          <option value="">{t('filterAll')}</option>
          {SHOP_STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </div>

      {failed ? (
        <div className="card">
          <p className="error">{t('loadShopsFailed')}</p>
          <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t('retry')}
          </button>
        </div>
      ) : !shops ? (
        <p className="muted">{t('loading')}</p>
      ) : shops.length === 0 ? (
        <div className="card muted">{t('noShops')}</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t('colName')}</th>
              <th>{t('colStatus')}</th>
              <th>{t('colCreated')}</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => (
              <tr key={s.id} className={s.id === selected ? 'selected' : undefined} onClick={() => setSelected(s.id)}>
                <td>{s.name}</td>
                <td>
                  <span className={`badge ${s.status}`}>{statusLabel(s.status)}</span>
                </td>
                <td>{dateTime(s.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selected ? <ShopDetail key={selected} id={selected} onChanged={() => setAttempt((n) => n + 1)} /> : null}
    </>
  )
}
