import { Tabs } from 'expo-router'
import { Icon, type IconName } from '../../components'
import { usePrivacyPrompt } from '../../features/consents/usePrivacyPrompt'
import { useShopPrompt } from '../../features/shop/useShopPrompt'
import { useProfileSync } from '../../features/profile/useProfileSync'
import { useLanguage } from '../../i18n'
import { useTheme } from '../../theme'

const tabs: { name: string; titleKey: string; icon: IconName }[] = [
  { name: 'prices', titleKey: 'prices', icon: 'prices' },
  { name: 'vault', titleKey: 'vault', icon: 'vault' },
  { name: 'shops', titleKey: 'tabShops', icon: 'shop' },
  { name: 'zakat', titleKey: 'zakat', icon: 'zakat' },
  { name: 'calculators', titleKey: 'calculators', icon: 'calculator' },
  { name: 'settings', titleKey: 'settings', icon: 'settings' },
]

export default function TabsLayout() {
  const { t } = useLanguage()
  const { colors, layout } = useTheme()
  useProfileSync() // copies language and jewelry opinion to the profile after sign-in
  useShopPrompt()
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
