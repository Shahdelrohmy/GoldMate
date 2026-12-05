import { View } from 'react-native'
import { Badge, Button, Card, Screen, ScreenHeader, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'

type ProfileScreenProps = {
  onBack: () => void
  name: string | null
  email: string | null
  accountType: 'individual' | 'shop'
  devMode: boolean
  onSignOut: () => void | Promise<void>
}

export function ProfileScreen({ onBack, name, email, accountType, devMode, onSignOut }: ProfileScreenProps) {
  const { t, language } = useLanguage()
  const { spacing } = useTheme()
  const line = (label: string, value: string) => (
    <View style={{ gap: spacing[1], alignItems: 'flex-start' }}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="heading">{value}</Text>
    </View>
  )

  return (
    <Screen>
      <ScreenHeader title={t('profileTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      <Text variant="label" tone="muted" style={{ marginBottom: spacing[4] }}>
        {t('profileSubtitle')}
      </Text>
      <View style={{ gap: spacing[4] }}>
        <Card flat style={{ padding: spacing[4], gap: spacing[4] }}>
          {devMode ? <Badge label={t('accountDevMode')} /> : null}
          {line(t('profileName'), name?.trim() || t('notProvided'))}
          {line(t('email'), email ?? t('notProvided'))}
          {line(t('accountTypeLabel'), accountType === 'shop' ? t('accountShop') : t('accountIndividual'))}
          {accountType === 'shop' ? (
            <Text variant="caption" tone="warning">
              {t('accountShopPending')}
            </Text>
          ) : null}
          {line(t('languageLabel'), language === 'ar' ? t('langNameAr') : t('langNameEn'))}
        </Card>
        <Button title={t('signOut')} variant="outline" fullWidth onPress={() => onSignOut()} />
      </View>
    </Screen>
  )
}
