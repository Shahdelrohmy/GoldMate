import { useEffect, useState, type FormEvent } from 'react'
import { createRange, deleteRange, listRanges, updateRange, validateRange, type PriceRange, type PriceRangeInput } from '../api/priceRanges'
import { errorText, useFeedback } from '../components/feedbackContext'
import { dateTime } from '../lib/format'
import { t } from '../strings'

type Draft = { piece_type: 'coin' | 'bar'; min_weight_g: string; max_weight_g: string; min_pct: string; max_pct: string; source_note: string }
const EMPTY: Draft = { piece_type: 'coin', min_weight_g: '', max_weight_g: '', min_pct: '', max_pct: '', source_note: '' }

const toDraft = (r: PriceRange): Draft => ({
  piece_type: r.piece_type,
  min_weight_g: String(r.min_weight_g),
  max_weight_g: String(r.max_weight_g),
  min_pct: String(r.min_pct),
  max_pct: String(r.max_pct),
  source_note: r.source_note ?? '',
})

const toInput = (d: Draft): PriceRangeInput => ({
  piece_type: d.piece_type,
  min_weight_g: d.min_weight_g.trim() === '' ? NaN : Number(d.min_weight_g),
  max_weight_g: d.max_weight_g.trim() === '' ? NaN : Number(d.max_weight_g),
  min_pct: d.min_pct.trim() === '' ? NaN : Number(d.min_pct),
  max_pct: d.max_pct.trim() === '' ? NaN : Number(d.max_pct),
  source_note: d.source_note.trim() === '' ? null : d.source_note.trim(),
})

function RangeForm({ initial, submitLabel, onSubmit, onCancel }: { initial: Draft; submitLabel: string; onSubmit: (input: PriceRangeInput) => Promise<void>; onCancel?: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const input = toInput(draft)
  const problem = validateRange(input)
  const set = (k: keyof Draft, v: string) => setDraft((d) => ({ ...d, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (problem) return
    setBusy(true)
    setError(undefined)
    try {
      await onSubmit(input)
      if (!onCancel) setDraft(EMPTY)
    } catch {
      setError(t('saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const num = (k: keyof Draft, label: Parameters<typeof t>[0]) => (
    <div className="field">
      <label htmlFor={`r-${k}`}>{t(label)}</label>
      <input id={`r-${k}`} inputMode="decimal" value={draft[k]} onChange={(e) => set(k, e.target.value)} />
    </div>
  )

  return (
    <form className="card" onSubmit={submit}>
      <div className="field">
        <label htmlFor="r-type">{t('colPieceType')}</label>
        <select id="r-type" value={draft.piece_type} onChange={(e) => set('piece_type', e.target.value)}>
          <option value="coin">{t('pieceCoin')}</option>
          <option value="bar">{t('pieceBar')}</option>
        </select>
      </div>
      {num('min_weight_g', 'colMinWeight')}
      {num('max_weight_g', 'colMaxWeight')}
      {num('min_pct', 'colMinPct')}
      {num('max_pct', 'colMaxPct')}
      <div className="field">
        <label htmlFor="r-note">{t('colSourceNote')}</label>
        <input id="r-note" value={draft.source_note} onChange={(e) => set('source_note', e.target.value)} />
        <span className="help">{t('sourceNoteHelp')}</span>
      </div>
      {problem && draft.min_weight_g !== '' && draft.max_weight_g !== '' && draft.min_pct !== '' && draft.max_pct !== '' ? <p className="error">{t(problem)}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <div className="row">
        <button className="btn" type="submit" disabled={busy || problem !== null}>
          {busy ? t('saving') : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="btn secondary" onClick={onCancel}>
            {t('cancel')}
          </button>
        ) : null}
      </div>
    </form>
  )
}

export function PriceRangesPage() {
  const { toast, confirm } = useFeedback()
  const [ranges, setRanges] = useState<PriceRange[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<string>()
  const [actionError, setActionError] = useState(false)
  const reload = () => setAttempt((n) => n + 1)

  useEffect(() => {
    let cancelled = false
    listRanges()
      .then((rows) => {
        if (!cancelled) {
          setRanges(rows)
          setFailed(false)
        }
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [attempt])

  async function remove(r: PriceRange) {
    if (!(await confirm({ title: t('delete'), body: t('confirmDeleteRange'), confirmLabel: t('delete'), danger: true }))) return
    setActionError(false)
    try {
      await deleteRange(r.id)
      toast('success', t('rangeDeleted'))
      reload()
    } catch (e) {
      setActionError(true)
      toast('error', errorText(e))
    }
  }

  return (
    <>
      <h1>{t('navRanges')}</h1>
      <p className="muted">{t('rangesIntro')}</p>
      {failed ? (
        <div className="card">
          <p className="error">{t('loadRangesFailed')}</p>
          <button className="btn" onClick={reload}>
            {t('retry')}
          </button>
        </div>
      ) : !ranges ? (
        <p className="muted">{t('loading')}</p>
      ) : ranges.length === 0 ? (
        <div className="card muted">{t('noRanges')}</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t('colPieceType')}</th>
              <th>{t('colWeightRange')}</th>
              <th>{t('colPctRange')}</th>
              <th>{t('colSourceNote')}</th>
              <th>{t('colUpdated')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ranges.map((r) =>
              editing === r.id ? (
                <tr key={r.id}>
                  <td colSpan={6}>
                    <RangeForm
                      initial={toDraft(r)}
                      submitLabel={t('save')}
                      onCancel={() => setEditing(undefined)}
                      onSubmit={async (input) => {
                        await updateRange(r.id, input)
                        toast('success', t('rangeSaved'))
                        setEditing(undefined)
                        reload()
                      }}
                    />
                  </td>
                </tr>
              ) : (
                <tr key={r.id}>
                  <td>{r.piece_type === 'coin' ? t('pieceCoin') : t('pieceBar')}</td>
                  <td>
                    {r.min_weight_g} – {r.max_weight_g} g
                  </td>
                  <td>
                    {r.min_pct}% – {r.max_pct}%
                  </td>
                  <td>{r.source_note ?? '—'}</td>
                  <td>{dateTime(r.updated_at)}</td>
                  <td className="actions">
                    <button className="btn secondary small" onClick={() => setEditing(r.id)}>
                      {t('edit')}
                    </button>
                    <button className="btn danger small" onClick={() => void remove(r)}>
                      {t('delete')}
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
      {actionError ? <p className="error">{t('actionFailed')}</p> : null}

      <h2>{t('addRange')}</h2>
      <RangeForm
        initial={EMPTY}
        submitLabel={t('addRange')}
        onSubmit={async (input) => {
          await createRange(input)
          toast('success', t('rangeSaved'))
          reload()
        }}
      />
    </>
  )
}
