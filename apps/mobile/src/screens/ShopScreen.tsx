import { useState } from 'react'
import { View } from 'react-native'
import { Badge, Button, Card, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { Shop, ShopFormInput, ShopStatus, ViewStatus } from '../types'
import { ShopForm } from './ShopForm'

type ShopScreenProps = {
  status: ViewStatus
  shop: Shop | null
  onBack: () => void
  onReload: () => void
  onOpenShop: () => void
  onPickLicense: () => Promise<string | null>
  onSubmit: (input: ShopFormInput) => Promise<void>
  /** Only given in mock mode while developing. */
  onSimulate?: (status: ShopStatus) => void
}

/** One screen for the whole registration flow: form, pending, rejected, approved, suspended. */
export function ShopScreen({ status, shop, onBack, onReload, onOpenShop, onPickLicense, onSubmit, onSimulate }: ShopScreenProps) {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const [editing, setEditing] = useState(false)

  const statusCard = (current: Shop) => (
    <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
      <Badge label={t(`shopStatus_${current.status}`)} tone={current.status === 'approved' ? 'profit' : current.status === 'pending' ? 'gold' : 'loss'} />
      <Text variant="heading">{current.name}</Text>
      <Text variant="label" tone="muted">
        {current.address}
      </Text>
      <Text variant="label" tone="muted">
        {current.phone}
      </Text>
      <Text>{t(`shopStatusBody_${current.status}`)}</Text>
      {current.status === 'rejected' && current.rejectionReason ? (
        <View style={{ gap: spacing[1] }}>
          <Text variant="label">{t('rejectionReason')}</Text>
          <Text tone="loss">{current.rejectionReason}</Text>
        </View>
      ) : null}
    </Card>
  )

  const content = () => {
    if (status === 'loading') return <StatePanel kind="loading" title={t('loadingGeneric')} />
    if (status === 'error') return <StatePanel kind="error" title={t('errorTitle')} body={t('errorBody')} actionLabel={t('retry')} onAction={onReload} />
    if (!shop || editing) {
      return (
        <ShopForm
          existing={shop}
          onPickLicense={onPickLicense}
          onSubmit={async (input) => {
            await onSubmit(input)
            setEditing(false)
          }}
        />
      )
    }
    return (
      <View style={{ gap: spacing[4] }}>
        {statusCard(shop)}
        {shop.status === 'approved' ? <Button title={t('shopOpen')} fullWidth onPress={onOpenShop} /> : null}
        {shop.status === 'rejected' ? <Button title={t('shopEdit')} fullWidth onPress={() => setEditing(true)} /> : null}
        {shop.status === 'pending' ? (
          <>
            <Button title={t('shopRefresh')} fullWidth onPress={onReload} />
            <Button title={t('shopEdit')} variant="outline" fullWidth onPress={() => setEditing(true)} />
          </>
        ) : null}
        {onSimulate ? (
          <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
            <Text variant="caption" tone="warning">
              {t('shopSimulate')}
            </Text>
            {(['pending', 'approved', 'rejected'] as const).map((next) => (
              <Button key={next} title={t(`shopStatus_${next}`)} variant="outline" fullWidth onPress={() => onSimulate(next)} />
            ))}
          </Card>
        ) : null}
      </View>
    )
  }

  return (
    <Screen>
      <ScreenHeader title={shop ? t('shopTitle') : t('shopRegister')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      {content()}
    </Screen>
  )
}
