import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { t, type StringKey } from '../strings'

// Sidebar entries. Pages marked "soon" are filled in W4 (see the plan).
const NAV: { to: string; label: StringKey }[] = [
  { to: '/dashboard', label: 'navDashboard' },
  { to: '/settings', label: 'navSettings' },
  { to: '/shops', label: 'navShops' },
  { to: '/price-ranges', label: 'navRanges' },
  { to: '/gold-prices', label: 'navPrices' },
]

export function AdminLayout() {
  const { email, signOut } = useAuth()
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">{t('appName')}</div>
        <nav className="nav">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {t(item.label)}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          {email ? (
            <span>
              {t('signedInAs')} {email}
            </span>
          ) : null}
          <button className="btn secondary" onClick={() => void signOut()}>
            {t('signOut')}
          </button>
        </div>
      </aside>
      <main className="content wide">
        <Outlet />
      </main>
    </div>
  )
}
