import { useState } from 'react'
import { Screen, ScreenHeader, OptionChips, StatePanel, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { View } from 'react-native'
import { useTheme } from '../theme'

type OrderStatus = 'new' | 'confirmed' | 'ready' | 'done'

// S2: the shape of the Orders tab. The list is always empty until online purchase (F-22) exists, so no API is called here.
export function OrdersScreen() {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const [status, setStatus] = useState<OrderStatus>('new')
  const options = (['new', 'confirmed', 'ready', 'done'] as const).map((s) => ({ id: s, label: t(`orderStatus_${s}`) }))
  return (
    <Screen>
      <ScreenHeader title={t('shopTabOrders')} actions={<UtilityActions />} />
      <View style={{ marginBottom: spacing[4] }}>
        <OptionChips options={options} value={status} onChange={setStatus} />
      </View>
      <StatePanel kind="empty" icon="vault" title={t('ordersEmptyTitle')} body={t('ordersEmptyBody')} />
    </Screen>
  )
}
