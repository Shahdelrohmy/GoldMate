import { getZakatStatus } from '../../api'
import { Screen, ScreenHeader, StatePanel, UtilityActions } from '../../components'
import { useAsyncData } from '../../hooks/use-async-data'
import { useLanguage } from '../../i18n'
import { ZakatScreen } from '../../screens'

export default function ZakatRoute() {
  const { language, t } = useLanguage()
  const { data, status, retry } = useAsyncData(() => getZakatStatus(language), [language])

  // Never a blank screen: show loading, or the error with a retry button (the API can answer 404 when no price exists yet).
  if (!data) {
    return (
      <Screen>
        <ScreenHeader title={t('zakatTitle')} actions={<UtilityActions />} />
        <StatePanel
          kind={status === 'error' ? 'error' : 'loading'}
          title={status === 'error' ? t('errorTitle') : t('loading')}
          body={status === 'error' ? t('errorBody') : undefined}
          actionLabel={status === 'error' ? t('retry') : undefined}
          onAction={retry}
        />
      </Screen>
    )
  }
  return <ZakatScreen key={String(data.aboveNisab)} status={data} />
}
