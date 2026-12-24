import type { ReactNode } from 'react'
import { t } from '../strings'

/** Loading / error / empty states shared by the list pages. Renders `children` when there is something to show. */
export function ListState({ rows, failed, empty, onRetry, children }: { rows: unknown[] | undefined; failed?: string; empty: string; onRetry: () => void; children: ReactNode }) {
  if (failed)
    return (
      <div className="card">
        <p className="error">{failed}</p>
        <button className="btn" onClick={onRetry}>
          {t('retry')}
        </button>
      </div>
    )
  if (!rows)
    return (
      <>
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </>
    )
  if (rows.length === 0) return <div className="card empty">{empty}</div>
  return <>{children}</>
}
