import { useCallback, useEffect, useMemo, useState } from 'react'
import { dateTime } from '../lib/format'
import {
  approveShop,
  getShop,
  listShops,
  MAX_REJECT_REASON,
  rejectShop,
  reinstateShop,
  suspendShop,
  SHOP_STATUSES,
  type AdminShop,
  type AdminShopDetail,
  type ShopStatus,
} from '../api/shops'
import { Drawer } from '../components/feedback'
import { errorText, useFeedback } from '../components/feedbackContext'
import { t, type StringKey } from '../strings'

const statusLabel = (s: ShopStatus) => t(`status_${s}` as StringKey)

function premiumText(p: AdminShop['premium']) {
  if (!p) return t('premiumNone')
  const kind = p.type === 'per_piece' ? t('premiumPerPiece') : p.type === 'per_gram' ? t('premiumPerGram') : t('premiumPercent')
  return `${kind}: ${p.value}`
}

function ShopDetail({ id, onChanged, onClose }: { id: string; onChanged: () => void; onClose: () => void }) {
  const { toast, confirm } = useFeedback()
  const [shop, setShop] = useState<AdminShopDetail>()
  const [failed, setFailed] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [rejecting, setRejecting] = useState(false)
  const [suspending, setSuspending] = useState(false)
  const [reason, setReason] = useState('')
  const [attempt, setAttempt] = useState(0)
  const reload = () => setAttempt((n) => n + 1)

  useEffect(() => {
    let cancelled = false
    getShop(id)
      .then((row) => {
        if (!cancelled) {
          setShop(row)
          setFailed(undefined)
        }
      })
      .catch((e) => !cancelled && setFailed(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  async function act(run: () => Promise<unknown>, doneText: string) {
    setBusy(true)
    setError(undefined)
    try {
      await run()
      toast('success', doneText)
      setRejecting(false)
      setSuspending(false)
      setReason('')
      reload()
      onChanged()
    } catch (e) {
      const text = errorText(e)
      setError(text)
      toast('error', text)
      if ((e as { status?: number }).status === 409) {
        reload()
        onChanged()
      }
    } finally {
      setBusy(false)
    }
  }

  async function onApprove(s: AdminShopDetail) {
    const ok = await confirm({ title: t('approve'), body: t('confirmApprove', { name: s.name }), confirmLabel: t('approve') })
    if (ok) void act(() => approveShop(s.id), t('approveDone'))
  }

  async function onReject(s: AdminShopDetail, trimmed: string) {
    const ok = await confirm({ title: t('confirmRejectButton'), body: t('confirmReject', { name: s.name }), confirmLabel: t('confirmRejectButton'), danger: true })
    if (ok) void act(() => rejectShop(s.id, trimmed), t('rejectDone'))
  }

  async function onSuspend(s: AdminShopDetail, trimmed: string) {
    const ok = await confirm({ title: t('suspend'), body: t('confirmSuspend', { name: s.name }), confirmLabel: t('confirmSuspendButton'), danger: true })
    if (ok) void act(() => suspendShop(s.id, trimmed), t('suspendDone'))
  }

  async function onReinstate(s: AdminShopDetail) {
    const ok = await confirm({ title: t('reinstate'), body: t('confirmReinstate', { name: s.name }), confirmLabel: t('reinstate') })
    if (ok) void act(() => reinstateShop(s.id), t('reinstateDone'))
  }

  if (failed)
    return (
      <>
        <p className="error">{failed}</p>
        <button className="btn" onClick={reload}>
          {t('retry')}
        </button>
      </>
    )
  if (!shop) return <p className="muted">{t('loading')}</p>

  const trimmed = reason.trim()
  const reasonValid = trimmed.length > 0 && trimmed.length <= MAX_REJECT_REASON
  const hasLocation = shop.latitude != null && shop.longitude != null

  return (
    <>
      <span className={`badge ${shop.status}`}>{statusLabel(shop.status)}</span>
      <dl className="details">
        <dt>{t('shopAddress')}</dt>
        <dd>{shop.address}</dd>
        <dt>{t('shopPhone')}</dt>
        <dd>{shop.phone}</dd>
        <dt>{t('shopLocation')}</dt>
        <dd>{hasLocation ? `${shop.latitude}, ${shop.longitude}` : t('shopNoLocation')}</dd>
        <dt>{t('shopPremium')}</dt>
        <dd>{premiumText(shop.premium)}</dd>
        <dt>{t('colCreated')}</dt>
        <dd>{dateTime(shop.created_at)}</dd>
        {shop.rejection_reason ? (
          <>
            <dt>{shop.status === 'suspended' ? t('shopSuspendReason') : t('shopRejectionReason')}</dt>
            <dd>{shop.rejection_reason}</dd>
          </>
        ) : null}
      </dl>

      <h3>{t('shopLicense')}</h3>
      {shop.license_url ? (
        <>
          <img className="license" src={shop.license_url} alt={t('shopLicense')} />
          <p className="help">
            <a className="link" href={shop.license_url} target="_blank" rel="noreferrer">
              {t('viewLicenseFull')}
            </a>{' '}
            · {t('licenseExpires')}
          </p>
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
              <button className="btn danger" disabled={!reasonValid || busy} onClick={() => void onReject(shop, trimmed)}>
                {t('confirmRejectButton')}
              </button>
              <button className="btn secondary" disabled={busy} onClick={() => setRejecting(false)}>
                {t('cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => void onApprove(shop)}>
              {t('approve')}
            </button>
            <button className="btn secondary" disabled={busy} onClick={() => setRejecting(true)}>
              {t('reject')}
            </button>
          </div>
        )
      ) : null}
      {shop.status === 'approved' ? (
        suspending ? (
          <div className="field">
            <label htmlFor="suspend-reason">{t('suspendReasonLabel')}</label>
            <textarea id="suspend-reason" rows={3} maxLength={MAX_REJECT_REASON} value={reason} onChange={(e) => setReason(e.target.value)} />
            <span className="help">{t('rejectReasonHelp', { max: MAX_REJECT_REASON })}</span>
            <div className="row">
              <button className="btn danger" disabled={!reasonValid || busy} onClick={() => void onSuspend(shop, trimmed)}>
                {t('confirmSuspendButton')}
              </button>
              <button className="btn secondary" disabled={busy} onClick={() => setSuspending(false)}>
                {t('cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="row">
            <button className="btn secondary" disabled={busy} onClick={() => setSuspending(true)}>
              {t('suspend')}
            </button>
          </div>
        )
      ) : null}
      {shop.status === 'suspended' ? (
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => void onReinstate(shop)}>
            {t('reinstate')}
          </button>
        </div>
      ) : null}
      <p className="help">
        <button className="btn ghost small" onClick={onClose}>
          {t('close')}
        </button>
      </p>
    </>
  )
}

export function ShopsPage() {
  const [filter, setFilter] = useState<ShopStatus | ''>('')
  const [query, setQuery] = useState('')
  const [shops, setShops] = useState<AdminShop[]>()
  const [failed, setFailed] = useState<string>()
  const [selected, setSelected] = useState<AdminShop>()
  const [attempt, setAttempt] = useState(0)
  const [initialTab, setInitialTab] = useState(true)

  // One request loads every shop. Tabs, counts and search all work on this list, so they never disagree.
  useEffect(() => {
    let cancelled = false
    listShops()
      .then((rows) => {
        if (cancelled) return
        setShops(rows)
        setFailed(undefined)
        // First load: open the "Pending" tab when something is waiting, otherwise show everything.
        if (initialTab) {
          setInitialTab(false)
          if (rows.some((r) => r.status === 'pending')) setFilter('pending')
        }
      })
      .catch((e) => !cancelled && setFailed(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [attempt, initialTab])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: shops?.length ?? 0 }
    for (const s of SHOP_STATUSES) c[s] = shops?.filter((x) => x.status === s).length ?? 0
    return c
  }, [shops])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (shops ?? [])
      .filter((s) => (filter ? s.status === filter : true))
      .filter((s) => !q || [s.name, s.address, s.phone].some((v) => v.toLowerCase().includes(q)))
  }, [shops, filter, query])

  return (
    <>
      <h1>{t('navShops')}</h1>
      <p className="muted">{t('shopsIntro')}</p>

      <div className="tabs">
        <button className={filter === '' ? 'tab on' : 'tab'} onClick={() => setFilter('')}>
          {t('tabAll')} <span className="tab-count">{counts.all}</span>
        </button>
        {SHOP_STATUSES.map((s) => (
          <button key={s} className={filter === s ? 'tab on' : 'tab'} onClick={() => setFilter(s)}>
            {statusLabel(s)} <span className="tab-count">{counts[s]}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <input className="search" type="search" placeholder={t('searchShops')} aria-label={t('searchShops')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {failed ? (
        <div className="card">
          <p className="error">{failed}</p>
          <button className="btn" onClick={reload}>
            {t('retry')}
          </button>
        </div>
      ) : !shops ? (
        <>
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </>
      ) : visible.length === 0 ? (
        <div className="card empty">{t('noShops')}</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('colName')}</th>
                <th>{t('shopAddress')}</th>
                <th>{t('shopPhone')}</th>
                <th>{t('colStatus')}</th>
                <th>{t('colCreated')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr key={s.id} className="clickable" onClick={() => setSelected(s)}>
                  <td>
                    <strong>{s.name}</strong>
                  </td>
                  <td>{s.address}</td>
                  <td>{s.phone}</td>
                  <td>
                    <span className={`badge ${s.status}`}>{statusLabel(s.status)}</span>
                  </td>
                  <td>{dateTime(s.created_at)}</td>
                  <td>
                    <button
                      className={s.status === 'pending' ? 'btn small' : 'btn secondary small'}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelected(s)
                      }}
                    >
                      {s.status === 'pending' ? t('review') : t('open')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected ? (
        <Drawer title={selected.name} onClose={() => setSelected(undefined)}>
          <ShopDetail key={selected.id} id={selected.id} onChanged={reload} onClose={() => setSelected(undefined)} />
        </Drawer>
      ) : null}
    </>
  )
}
