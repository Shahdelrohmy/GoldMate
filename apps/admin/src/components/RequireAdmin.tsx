import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { t } from '../strings'

// Route guard. Non-admins never see the layout or any page.
export function RequireAdmin() {
  const { state, signOut, recheck } = useAuth()

  if (state === 'signedOut') return <Navigate to="/login" replace />
  if (state === 'admin') return <Outlet />

  return (
    <div className="center">
      <div className="card">
        {state === 'denied' ? (
          <>
            <h1>{t('deniedTitle')}</h1>
            <p>{t('deniedBody')}</p>
            <button className="btn secondary" onClick={() => void signOut()}>
              {t('signOut')}
            </button>
          </>
        ) : state === 'error' ? (
          <>
            <h1>{t('checkFailedTitle')}</h1>
            <p>{t('checkFailedBody')}</p>
            <div className="row">
              <button className="btn" onClick={recheck}>
                {t('retry')}
              </button>
              <button className="btn secondary" onClick={() => void signOut()}>
                {t('signOut')}
              </button>
            </div>
          </>
        ) : (
          <p className="muted">{t('loading')}</p>
        )}
      </div>
    </div>
  )
}
