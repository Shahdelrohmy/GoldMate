import { useEffect, useState, type FormEvent } from 'react'
import { getSetting, saveSetting, SETTINGS, USE_MOCK_SETTINGS, type SettingDef } from '../api/settings'
import { errorText, useFeedback } from '../components/feedbackContext'
import { t } from '../strings'

type RowStatus = 'idle' | 'saving' | 'saved' | 'error'

function SettingRow({ def, initial }: { def: SettingDef; initial: number }) {
  const { toast } = useFeedback()
  const [text, setText] = useState(String(initial))
  const [status, setStatus] = useState<RowStatus>('idle')
  const value = Number(text)
  const valid = text.trim() !== '' && Number.isFinite(value) && def.isValid(value)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    setStatus('saving')
    try {
      await saveSetting(def.key, value)
      setStatus('saved')
      toast('success', t('settingSaved'))
    } catch (e) {
      setStatus('error')
      toast('error', errorText(e))
    }
  }

  // Display helpers only (no business math): readable units next to the raw stored value.
  const preview =
    def.key === 'default_spread_piasters_per_gram' && valid
      ? t('spreadPreview', { value: (value / 100).toFixed(2) })
      : def.key === 'zakat_rate' && valid
        ? t('ratePreview', { value: +(value * 100).toFixed(3) })
        : null

  return (
    <form className="card" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor={def.key}>{t(def.label)}</label>
        <input
          id={def.key}
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setStatus('idle')
          }}
        />
        <span className="help">{t(def.help)}</span>
        {preview ? <span className="help">{preview}</span> : null}
        {!valid ? <span className="error">{t('invalidValue')}</span> : null}
      </div>
      <div className="row">
        <button className="btn" type="submit" disabled={!valid || status === 'saving'}>
          {status === 'saving' ? t('saving') : t('save')}
        </button>
        {status === 'saved' ? <span className="success">{t('saved')}</span> : null}
        {status === 'error' ? <span className="error">{t('saveFailed')}</span> : null}
      </div>
    </form>
  )
}

export function SettingsPage() {
  const [values, setValues] = useState<Record<string, number>>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all(SETTINGS.map(async (def) => [def.key, await getSetting(def.key)] as const))
      .then((entries) => {
        if (!cancelled) {
          setValues(Object.fromEntries(entries))
          setFailed(false)
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  return (
    <>
      <h1>{t('settingsTitle')}</h1>
      <p className="muted">{t('settingsIntro')}</p>
      {USE_MOCK_SETTINGS ? <div className="notice">{t('mockNotice')}</div> : null}
      {failed ? (
        <div className="card">
          <p className="error">{t('loadSettingsFailed')}</p>
          <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t('retry')}
          </button>
        </div>
      ) : !values ? (
        <p className="muted">{t('loading')}</p>
      ) : (
        SETTINGS.map((def) => <SettingRow key={def.key} def={def} initial={values[def.key]} />)
      )}
    </>
  )
}
