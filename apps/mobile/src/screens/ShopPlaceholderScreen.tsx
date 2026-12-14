import { Screen, ScreenHeader, StatePanel } from '../components'
import { useLanguage } from '../i18n'

/** A shop tab whose real screen arrives in W4. */
export function ShopPlaceholderScreen({ titleKey }: { titleKey: string }) {
  const { t } = useLanguage()
  return (
    <Screen>
      <ScreenHeader title={t(titleKey)} />
      <StatePanel kind="empty" title={t('comingSoon')} />
    </Screen>
  )
}
