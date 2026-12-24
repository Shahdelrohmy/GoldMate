import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { listShops } from '../api/shops'
import { useAuth } from '../auth/AuthProvider'
import { applyTheme, getTheme, type Theme } from '../lib/theme'
import { t, type StringKey } from '../strings'

const NAV: { to: string; label: StringKey }[] = [
  { to: '/dashboard', label: 'navDashboard' },
  { to: '/shops', label: 'navShops' },
  { to: '/users', label: 'navUsers' },
  { to: '/invoices', label: 'navInvoices' },
  { to: '/reviews', label: 'navReviews' },
  { to: '/gold-prices', label: 'navPrices' },
  { to: '/price-ranges', label: 'navRanges' },
  { to: '/settings', label: 'navSettings' },
]

export function AdminLayout() {
  const { email, signOut } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(getTheme())
  const [pending, setPending] = useState(0)

  useEffect(() => applyTheme(theme), [theme])

  // Count of shops waiting for review, shown next to "Shops" and refreshed on every page change.
  useEffect(() => {
    let cancelled = false
    listShops('pending')
      .then((rows) => !cancelled && setPending(rows.length))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [location.pathname])

  const current = NAV.find((n) => location.pathname.startsWith(n.to))

  return (
    <div className="layout">
      <aside className={open ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <span className="brand-mark">G</span>
          {t('appName')}
        </div>
        <nav className="nav" onClick={() => setOpen(false)}>
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {t(item.label)}
              {item.to === '/shops' && pending > 0 ? <span className="nav-badge">{pending}</span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          {email ? <span className="muted">{email}</span> : null}
          <button className="btn secondary" onClick={() => void signOut()}>
            {t('signOut')}
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="row">
            <button className="btn secondary small menu-btn" onClick={() => setOpen((v) => !v)} aria-label={t('menu')}>
              ☰
            </button>
            <span className="topbar-title">{current ? t(current.label) : t('appName')}</span>
          </div>
          <div className="topbar-actions">
            <button className="btn secondary small" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? t('themeLight') : t('themeDark')}
            </button>
            <span className="avatar" title={email ?? ''}>
              {(email ?? 'A').slice(0, 1).toUpperCase()}
            </span>
          </div>
        </header>
        <main className="content wide">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
