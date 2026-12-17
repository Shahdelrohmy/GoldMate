import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { setShopPremium } from '../../api'
import { Button, Card, Screen, ScreenHeader, Text, UtilityActions } from '../../components'
import { useAuth } from '../../features/auth/AuthProvider'
import { useShop } from '../../features/shop/ShopProvider'
import { useLanguage } from '../../i18n'
import { PremiumForm } from '../../screens/PremiumForm'
import { useTheme } from '../../theme'

// Shop details are read-only here (an approved shop cannot be edited, the API answers 409). The premium is edited here (F-19, S4).
export default function ShopAccountRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const { ownerKey } = useAuth()
  const { shop, setShop } = useShop()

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
        {shop?.status === 'approved' ? (
          <PremiumForm current={shop.premium} onSave={async (premium) => setShop(await setShopPremium(ownerKey, premium))} />
        ) : (
          <Text variant="label" tone="muted">{t('premiumOnlyApproved')}</Text>
        )}
        <Button title={t('shopTitle')} variant="outline" fullWidth onPress={() => router.push('/shop')} />
        {/* Settings holds language, privacy, export, delete account and the way to sign out (F-05). */}
        <Button title={t('settings')} variant="outline" fullWidth onPress={() => router.push('/account-settings')} />
      </View>
    </Screen>
  )
}
