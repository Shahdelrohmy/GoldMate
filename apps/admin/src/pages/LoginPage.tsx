import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { t } from '../strings'

export function LoginPage() {
  const { state, signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  if (state === 'admin' || state === 'checking') return <Navigate to="/dashboard" replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFailed(false)
    const ok = await signIn(email.trim(), password)
    setFailed(!ok)
    setBusy(false)
  }

  return (
    <div className="login">
      <div className="login-hero">
        <div className="brand">
          <span className="brand-mark">G</span>
          {t('appName')}
        </div>
        <h2>{t('loginHeroTitle')}</h2>
        <p>{t('loginHeroBody')}</p>
      </div>
      <div className="login-form">
        <form onSubmit={onSubmit}>
          <h1>{t('signInTitle')}</h1>
          {!supabase ? <p className="error">{t('supabaseMissing')}</p> : null}
          <div className="field">
            <label htmlFor="email">{t('email')}</label>
            <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="password">{t('password')}</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {failed ? <p className="error">{t('loginFailed')}</p> : null}
          <button className="btn" type="submit" disabled={busy || !supabase}>
            {busy ? t('signingIn') : t('signIn')}
          </button>
        </form>
      </div>
    </div>
  )
}
