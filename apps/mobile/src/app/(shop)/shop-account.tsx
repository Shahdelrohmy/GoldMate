import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Button, Card, Screen, ScreenHeader, Text, UtilityActions } from '../../components'
import { useShop } from '../../features/shop/ShopProvider'
import { useLanguage } from '../../i18n'
import { useTheme } from '../../theme'

// Read-only for now. Editing and the premium screen are W4.
export default function ShopAccountRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const { shop } = useShop()

  return (
    <Screen>
      <ScreenHeader title={t('shopTabProfile')} actions={<UtilityActions />} />
      <View style={{ gap: spacing[4] }}>
        {shop ? (
          <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="heading">{shop.name}</Text>
            <Text variant="label" tone="muted">{shop.address}</Text>
            <Text variant="label" tone="muted">{shop.phone}</Text>
          </Card>
        ) : null}
        <Button title={t('shopTitle')} variant="outline" fullWidth onPress={() => router.push('/shop')} />
        {/* Settings holds language, privacy, export, delete account and the way to sign out (F-05). */}
        <Button title={t('settings')} variant="outline" fullWidth onPress={() => router.push('/account-settings')} />
      </View>
    </Screen>
  )
}
