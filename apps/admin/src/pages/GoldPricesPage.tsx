import { useEffect, useState, type FormEvent } from 'react'
import { getLatestPrice, postManualPrice, type PriceSnapshot } from '../api/goldPrices'
import { ApiError } from '../lib/api'
import { errorText, useFeedback } from '../components/feedbackContext'
import { dateTime, egp } from '../lib/format'
import { t } from '../strings'

export function GoldPricesPage() {
  const { toast, confirm } = useFeedback()
  const [snap, setSnap] = useState<PriceSnapshot | null>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [ounce, setOunce] = useState('')
  const [rate, setRate] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()

  useEffect(() => {
    let cancelled = false
    getLatestPrice()
      .then((s) => {
        if (!cancelled) {
          setSnap(s)
          setFailed(false)
        }
      })
      .catch((e) => {
        if (cancelled) return
        if (e instanceof ApiError && e.code === 'price_unavailable') setSnap(null)
        else setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const o = Number(ounce)
  const r = Number(rate)
  const valid = ounce.trim() !== '' && rate.trim() !== '' && Number.isFinite(o) && Number.isFinite(r) && o > 0 && r > 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    if (!(await confirm({ title: t('manualPriceTitle'), body: t('confirmManualPrice'), confirmLabel: t('saveManualPrice') }))) return
    setBusy(true)
    setMsg(undefined)
    try {
      setSnap(await postManualPrice({ ounce_usd: o, usd_egp: r }))
      setOunce('')
      setRate('')
      setMsg({ ok: true, text: t('saved') })
      toast('success', t('priceSaved'))
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
      toast('error', errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1>{t('navPrices')}</h1>
      {failed ? (
        <div className="card">
          <p className="error">{t('loadPriceFailed')}</p>
          <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t('retry')}
          </button>
        </div>
      ) : snap === undefined ? (
        <p className="muted">{t('loading')}</p>
      ) : snap === null ? (
        <div className="card muted">{t('noPriceYet')}</div>
      ) : (
        <div className="card">
          <table className="table">
            <thead>
              <tr>
                <th>{t('colKarat')}</th>
                <th>{t('colGramPrice')}</th>
              </tr>
            </thead>
            <tbody>
              {(['24', '21', '18'] as const).map((k) => (
                <tr key={k}>
                  <td>{k}K</td>
                  <td>{egp(snap.gram_price_piasters[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="details">
            <dt>{t('colSource')}</dt>
            <dd>{snap.source === 'manual' ? t('sourceManual') : t('sourceApi')}</dd>
            <dt>{t('colFetchedAt')}</dt>
            <dd>{dateTime(snap.fetched_at)}</dd>
            <dt>{t('ounceUsd')}</dt>
            <dd>{snap.ounce_usd}</dd>
            <dt>{t('usdEgp')}</dt>
            <dd>{snap.usd_egp}</dd>
          </dl>
        </div>
      )}

      <h2>{t('manualPriceTitle')}</h2>
      <p className="muted">{t('manualPriceIntro')}</p>
      <form className="card" onSubmit={submit}>
        <div className="field">
          <label htmlFor="ounce">{t('ounceUsd')}</label>
          <input id="ounce" inputMode="decimal" value={ounce} onChange={(e) => setOunce(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="rate">{t('usdEgp')}</label>
          <input id="rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        <div className="row">
          <button className="btn" type="submit" disabled={!valid || busy}>
            {busy ? t('saving') : t('saveManualPrice')}
          </button>
          {msg ? <span className={msg.ok ? 'success' : 'error'}>{msg.text}</span> : null}
        </div>
      </form>
    </>
  )
}
