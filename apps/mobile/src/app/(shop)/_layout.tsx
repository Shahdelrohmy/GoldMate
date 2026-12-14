import { Tabs } from 'expo-router'
import { Icon, type IconName } from '../../components'
import { usePrivacyPrompt } from '../../features/consents/usePrivacyPrompt'
import { useProfileSync } from '../../features/profile/useProfileSync'
import { useLanguage } from '../../i18n'
import { useTheme } from '../../theme'

const tabs: { name: string; titleKey: string; icon: IconName }[] = [
  { name: 'price-board', titleKey: 'shopTabPrices', icon: 'prices' },
  { name: 'catalog', titleKey: 'shopTabCatalog', icon: 'jewelry' },
  { name: 'invoices', titleKey: 'shopTabInvoices', icon: 'camera' },
  { name: 'orders', titleKey: 'shopTabOrders', icon: 'vault' },
  { name: 'shop-account', titleKey: 'shopTabProfile', icon: 'user' },
]

export default function ShopTabsLayout() {
  const { t } = useLanguage()
  const { colors, layout } = useTheme()
  useProfileSync()
  usePrivacyPrompt()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, borderTopWidth: layout.stroke },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.titleKey),
            tabBarIcon: ({ focused }) => <Icon name={tab.icon} color={focused ? colors.gold : colors.muted} />,
          }}
        />
      ))}
    </Tabs>
  )
}
