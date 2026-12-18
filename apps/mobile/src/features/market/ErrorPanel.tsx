import { errorReason } from '../../api/error-reason'
import { StatePanel } from '../../components'
import { useLanguage } from '../../i18n'

/** The error look every M1 screen uses: says WHY loading failed and gives a retry button. */
export function ErrorPanel({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useLanguage()
  const reason = errorReason(error)
  return <StatePanel kind="error" title={t('errorTitle')} body={`${t(reason.key)} (${reason.code})`} actionLabel={t('retry')} onAction={onRetry} />
}
