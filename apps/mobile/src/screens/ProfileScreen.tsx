import { useState } from 'react'
import { View } from 'react-native'
import { Badge, Button, Card, ConfirmDialog, Icon, Screen, ScreenHeader, Text, UtilityActions, type IconName } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { Shop } from '../types'
import { usePremiumLabel } from './PremiumForm'

type ProfileScreenProps = {
  onBack: () => void
  name: string | null
  email: string | null
  accountType: 'individual' | 'shop'
  devMode: boolean
  onSignOut: () => void | Promise<void>
  shop: Shop | null
  onOpenShop: () => void
  onOpenOrders: () => void
  onOpenNotifications: () => void
}

// Profile for both account types. A customer sees an account card; a shop owner also sees the shop card (no customer-only parts).
export function ProfileScreen({ onBack, name, email, accountType, devMode, onSignOut, shop, onOpenShop, onOpenOrders, onOpenNotifications }: ProfileScreenProps) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius, layout } = useTheme()
  const premiumLabel = usePremiumLabel()
  const [confirming, setConfirming] = useState(false)
  const isShop = accountType === 'shop'
  const displayName = name?.trim() || email?.split('@')[0] || t('notProvided')
  const initial = displayName.charAt(0).toUpperCase()

  const row = (icon: IconName, label: string, value: string, last = false) => (
    <View
      key={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
        paddingVertical: spacing[3],
        borderBottomWidth: last ? 0 : layout.stroke,
        borderBottomColor: colors.border,
      }}
    >
      <Icon name={icon} size={20} color={colors.gold} />
      <View style={{ flex: 1, gap: 2, alignItems: 'flex-start' }}>
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        <Text variant="label">{value}</Text>
      </View>
    </View>
  )

  const shopOwned = isShop && shop !== null
  const accountRows: [IconName, string, string][] = [
    ['user', t('profileName'), name?.trim() || t('notProvided')],
    ['mail', t('email'), email ?? t('notProvided')],
    [isShop ? 'shop' : 'vault', t('accountTypeLabel'), isShop ? t('accountShop') : t('accountIndividual')],
    ['info', t('languageLabel'), language === 'ar' ? t('langNameAr') : t('langNameEn')],
  ]

  return (
    <Screen>
      <ScreenHeader title={t('profileTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      <View style={{ gap: spacing[4] }}>
        <Card style={{ padding: spacing[6], alignItems: 'center', gap: spacing[2] }}>
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: radius.pill,
              backgroundColor: colors.gold,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: spacing[2],
            }}
          >
            <Text variant="display" tone="onGold">
              {initial}
            </Text>
          </View>
          <Text variant="title">{displayName}</Text>
          {email ? (
            <Text variant="label" tone="muted">
              {email}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] }}>
            <Badge label={isShop ? t('accountShop') : t('accountIndividual')} />
            {devMode ? <Badge label={t('accountDevMode')} tone="loss" /> : null}
          </View>
        </Card>

        <Card flat style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4], paddingBottom: spacing[1] }}>
          <Text variant="heading">{t('profileAccountSection')}</Text>
          {accountRows.map(([icon, label, value], i) => row(icon, label, value, i === accountRows.length - 1))}
        </Card>

        {shopOwned && shop ? (
          <Card flat style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4], paddingBottom: spacing[1] }}>
            <Text variant="heading">{t('profileShopSection')}</Text>
            {row('shop', shop.name, shop.address)}
            {row('info', t('profileShopStatus'), t(`shopStatus_${shop.status}`))}
            {row('zakat', t('profileShopPremium'), shop.premium ? premiumLabel(shop.premium) : t('profileShopPremiumMissing'), true)}
          </Card>
        ) : null}

        {isShop ? (
          <Button title={shop ? t('profileOpenMyShop') : t('shopRegister')} variant="outline" fullWidth onPress={onOpenShop} />
        ) : (
          <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="heading">{t('profileBecomeShop')}</Text>
            <Text variant="label" tone="muted">
              {t('profileBecomeShopBody')}
            </Text>
            <Button title={shop ? t('shopTitle') : t('shopRegister')} variant="outline" fullWidth onPress={onOpenShop} style={{ marginTop: spacing[2] }} />
          </Card>
        )}

        <Button title={t('ntfTitle')} variant="outline" fullWidth onPress={onOpenNotifications} />
        {isShop ? null : <Button title={t('ordMyTitle')} variant="outline" fullWidth onPress={onOpenOrders} />}

        <Button title={t('signOut')} variant="danger" fullWidth onPress={() => setConfirming(true)} />
      </View>

      <ConfirmDialog
        visible={confirming}
        title={t('signOutConfirmTitle')}
        message={t('signOutConfirmBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('signOut')}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          void onSignOut()
        }}
      />
    </Screen>
  )
}
