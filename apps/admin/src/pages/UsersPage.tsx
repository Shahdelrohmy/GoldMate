import { useMemo, useState } from 'react'
import { listUsers, type AdminUser } from '../api/moderation'
import { ListState } from '../components/ListState'
import { dateTime } from '../lib/format'
import { useList } from '../lib/useList'
import { t, type StringKey } from '../strings'

const ROLES: AdminUser['role'][] = ['individual', 'shop', 'admin']

export function UsersPage() {
  const { rows, failed, reload } = useList(listUsers)
  const [role, setRole] = useState<AdminUser['role'] | ''>('')
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((u) => (!role || u.role === role) && (!q || (u.email ?? '').toLowerCase().includes(q)))
  }, [rows, role, query])
  const count = (r: AdminUser['role']) => rows?.filter((u) => u.role === r).length ?? 0

  return (
    <>
      <h1>{t('navUsers')}</h1>
      <p className="muted">{t('usersIntro')}</p>
      <div className="tabs">
        <button className={role === '' ? 'tab on' : 'tab'} onClick={() => setRole('')}>
          {t('tabAll')} <span className="tab-count">{rows?.length ?? 0}</span>
        </button>
        {ROLES.map((r) => (
          <button key={r} className={role === r ? 'tab on' : 'tab'} onClick={() => setRole(r)}>
            {t(`role_${r}` as StringKey)} <span className="tab-count">{count(r)}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <input className="search" type="search" placeholder={t('searchUsers')} aria-label={t('searchUsers')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ListState rows={rows ? visible : undefined} failed={failed} empty={t('noUsers')} onRetry={reload}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('email')}</th>
                <th>{t('colRole')}</th>
                <th>{t('colLanguage')}</th>
                <th>{t('colCreated')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.email ?? '—'}</strong>
                  </td>
                  <td>
                    <span className={`badge ${u.role === 'admin' ? 'rejected' : u.role === 'shop' ? 'approved' : 'pending'}`}>{t(`role_${u.role}` as StringKey)}</span>
                  </td>
                  <td>{u.language === 'ar' ? 'العربية' : 'English'}</td>
                  <td>{dateTime(u.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListState>
    </>
  )
}
