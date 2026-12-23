import { createContext, useContext } from 'react'
import { t } from '../strings'

export type ToastKind = 'success' | 'error'
export type Toast = { id: number; kind: ToastKind; text: string }
export type ConfirmOptions = { title: string; body?: string; confirmLabel: string; danger?: boolean }

type Feedback = {
  toast: (kind: ToastKind, text: string) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
}

export const FeedbackContext = createContext<Feedback | null>(null)

export function useFeedback(): Feedback {
  const ctx = useContext(FeedbackContext)
  if (!ctx) throw new Error('useFeedback must be used inside <FeedbackProvider>')
  return ctx
}

/** Turns an API failure into a message that says what really happened (not one generic text). */
export function errorText(e: unknown): string {
  const err = e as { status?: number; code?: string }
  if (err?.status === 0) return t('errUnreachable')
  if (err?.status === 401) return t('errSession')
  if (err?.status === 403) return t('errForbidden')
  if (err?.status === 409) return t('shopNotPending')
  if (err?.status === 404) return t('errNotFound')
  return t('actionFailed')
}
