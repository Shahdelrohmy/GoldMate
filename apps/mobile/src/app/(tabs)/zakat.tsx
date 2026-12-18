import { getZakatStatus, recordZakatPayment } from '../../api'
import { errorReason } from '../../api/error-reason'
import { Screen, ScreenHeader, StatePanel, UtilityActions } from '../../components'
import { useAsyncData } from '../../hooks/use-async-data'
import { useRefreshOnFocus } from '../../hooks/use-refresh-on-focus'
import { useLanguage } from '../../i18n'
import { ZakatScreen } from '../../screens'

export default function ZakatRoute() {
  const { language, t } = useLanguage()
  const { data, status, error, retry, refresh } = useAsyncData(() => getZakatStatus(language), [language])
  // Coming back from the Vault (after adding a piece) reloads the zakat quietly.
  useRefreshOnFocus(refresh)

  // Never a blank screen: show loading, or the error with its REASON and a retry button.
  // The reason + technical code ("404 price_unavailable") is what to look for in the API terminal.
  if (!data) {
    const reason = status === 'error' ? errorReason(error) : undefined
    if (reason && __DEV__) console.warn(`Zakat screen failed: ${reason.code}`, error)
    return (
      <Screen>
        <ScreenHeader title={t('zakatTitle')} actions={<UtilityActions />} />
        <StatePanel
          kind={reason ? 'error' : 'loading'}
          title={reason ? t('errorTitle') : t('loading')}
          body={reason ? `${t(reason.key)}\n${t('errorCodeLabel')}: ${reason.code}` : undefined}
          actionLabel={reason ? t('retry') : undefined}
          onAction={retry}
        />
      </Screen>
    )
  }
  return (
    <ZakatScreen
      key={String(data.aboveNisab)}
      status={data}
      onPaid={async (amountEgp) => {
        await recordZakatPayment(amountEgp)
        refresh() // reload quietly so "Last payment" shows the new date
      }}
    />
  )
}
