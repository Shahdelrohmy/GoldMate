// Turns an API error into a translation key + a short technical code, so the screen can say WHY loading failed
// instead of a generic message. The code ("404 price_unavailable") is what the team looks for in the backend terminal.
import { ApiError } from './client'

export type ErrorReason = { key: string; code: string }

export function errorReason(error: unknown): ErrorReason {
  if (!(error instanceof ApiError)) return { key: 'errUnknown', code: 'app_error' }
  const code = `${error.status} ${error.code}`
  if (error.code === 'unreachable') return { key: 'errUnreachable', code }
  if (error.code === 'price_unavailable') return { key: 'errNoPrice', code }
  if (error.status === 401) return { key: 'errUnauthorized', code }
  if (error.status === 403) return { key: 'errForbidden', code }
  if (error.status >= 500) return { key: 'errServer', code }
  return { key: 'errUnknown', code }
}
