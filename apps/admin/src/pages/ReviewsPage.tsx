import { useMemo, useState } from 'react'
import { deleteReview, listReviews } from '../api/moderation'
import { ListState } from '../components/ListState'
import { errorText, useFeedback } from '../components/feedbackContext'
import { dateTime } from '../lib/format'
import { useList } from '../lib/useList'
import { t } from '../strings'

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

export function ReviewsPage() {
  const { rows, failed, reload } = useList(listReviews)
  const { toast, confirm } = useFeedback()
  const [lowOnly, setLowOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string>()

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((r) => (!lowOnly || r.rating <= 2) && (!q || `${r.shop.name} ${r.comment ?? ''}`.toLowerCase().includes(q)))
  }, [rows, lowOnly, query])

  async function onDelete(id: string, shopName: string) {
    const ok = await confirm({ title: t('deleteReview'), body: t('confirmDeleteReview', { name: shopName }), confirmLabel: t('deleteReview'), danger: true })
    if (!ok) return
    setBusy(id)
    try {
      await deleteReview(id)
      toast('success', t('reviewDeleted'))
    } catch (e) {
      toast('error', errorText(e))
    } finally {
      setBusy(undefined)
      reload()
    }
  }

  return (
    <>
      <h1>{t('navReviews')}</h1>
      <p className="muted">{t('reviewsIntro')}</p>
      <div className="tabs">
        <button className={!lowOnly ? 'tab on' : 'tab'} onClick={() => setLowOnly(false)}>
          {t('tabAll')} <span className="tab-count">{rows?.length ?? 0}</span>
        </button>
        <button className={lowOnly ? 'tab on' : 'tab'} onClick={() => setLowOnly(true)}>
          {t('reviewsLow')} <span className="tab-count">{rows?.filter((r) => r.rating <= 2).length ?? 0}</span>
        </button>
      </div>
      <div className="toolbar">
        <input className="search" type="search" placeholder={t('searchReviews')} aria-label={t('searchReviews')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ListState rows={rows ? visible : undefined} failed={failed} empty={t('noReviews')} onRetry={reload}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('colShop')}</th>
                <th>{t('colRating')}</th>
                <th>{t('colComment')}</th>
                <th>{t('colCreated')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.shop.name}</strong>
                  </td>
                  <td aria-label={`${r.rating} / 5`}>{stars(r.rating)}</td>
                  <td>
                    {r.comment ?? <span className="muted">{t('noComment')}</span>}
                    {r.reply ? <div className="help">{t('shopReply', { text: r.reply })}</div> : null}
                  </td>
                  <td>{dateTime(r.created_at)}</td>
                  <td>
                    <button className="btn danger small" disabled={busy === r.id} onClick={() => void onDelete(r.id, r.shop.name)}>
                      {t('deleteReview')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListState>
    </>
  )
}
