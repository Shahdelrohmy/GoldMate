import { useState } from 'react'
import { View } from 'react-native'
import { Button, Card, OptionChips, Screen, Text } from '../components'
import { useOnboarding, type AccountType } from '../features/onboarding/OnboardingProvider'
import { useLanguage, type Language } from '../i18n'
import { useTheme } from '../theme'

const STEPS = 3 // 3 intro pages, then the account type page

export default function OnboardingRoute() {
  const { t, language, setLanguage } = useLanguage()
  const { spacing } = useTheme()
  const { complete } = useOnboarding()
  const [step, setStep] = useState(0)
  const [accountType, setAccountType] = useState<AccountType>('individual')
  const lastPage = step === STEPS

  return (
    <Screen contentStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: spacing[6] }}>
      <View style={{ gap: spacing[4] }}>
        {step === 0 ? (
          <View style={{ gap: spacing[2] }}>
            <Text variant="label" tone="muted">{t('onbChooseLanguage')}</Text>
            <OptionChips<Language>
              value={language}
              onChange={setLanguage}
              options={[{ id: 'ar', label: t('langNameAr') }, { id: 'en', label: t('langNameEn') }]}
            />
          </View>
        ) : null}

        {!lastPage ? (
          <Card>
            <View style={{ gap: spacing[3] }}>
              <Text variant="title">{t(`onb${step + 1}Title`)}</Text>
              <Text tone="muted">{t(`onb${step + 1}Body`)}</Text>
            </View>
          </Card>
        ) : (
          <View style={{ gap: spacing[3] }}>
            <Text variant="title">{t('onbAccountTitle')}</Text>
            <OptionChips<AccountType>
              variant="segmented"
              value={accountType}
              onChange={setAccountType}
              options={[{ id: 'individual', label: t('accountIndividual') }, { id: 'shop', label: t('accountShop') }]}
            />
            <Text tone="muted">{accountType === 'individual' ? t('accountIndividualBody') : t('accountShopBody')}</Text>
            {accountType === 'shop' ? <Text variant="caption" tone="warning">{t('accountShopNote')}</Text> : null}
          </View>
        )}
      </View>

      <View style={{ gap: spacing[3] }}>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>{`${step + 1} / ${STEPS + 1}`}</Text>
        <Button
          fullWidth
          title={lastPage ? t('onbStart') : t('onbNext')}
          onPress={() => (lastPage ? complete(accountType) : setStep(step + 1))}
        />
      </View>
    </Screen>
  )
}
