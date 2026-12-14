import { View } from 'react-native'
import { Button, Card, Screen, ScreenHeader, StatePanel, Text, ToggleRow, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import type { ViewStatus } from '../types'

type ConsentsScreenProps = {
  status: ViewStatus
  privacy: boolean
  tracking: boolean
  saving: boolean
  failed: boolean
  onBack: () => void
  onRetry: () => void
  onChange: (type: 'privacy' | 'activity_tracking', granted: boolean) => void
}

/** Settings view: each consent has its own switch and can be withdrawn at any time. */
export function ConsentsScreen({ status, privacy, tracking, saving, failed, onBack, onRetry, onChange }: ConsentsScreenProps) {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  const section = (type: 'privacy' | 'activity_tracking', title: string, body: string, value: boolean) => (
    <Card flat style={{ padding: spacing[4], gap: spacing[2] }}>
      <ToggleRow label={title} value={value} onChange={(next) => !saving && onChange(type, next)} />
      <Text variant="caption" tone="muted">
        {body}
      </Text>
    </Card>
  )

  return (
    <Screen>
      <ScreenHeader title={t('privacyTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />
      {status === 'loading' ? (
        <StatePanel kind="loading" title={t('loadingGeneric')} />
      ) : status === 'error' ? (
        <StatePanel kind="error" title={t('errorTitle')} body={t('errorBody')} actionLabel={t('retry')} onAction={onRetry} />
      ) : (
        <View style={{ gap: spacing[4] }}>
          {section('privacy', t('consentPrivacy'), t('consentPrivacyBody'), privacy)}
          {section('activity_tracking', t('consentTracking'), t('consentTrackingBody'), tracking)}
          {failed ? (
            <Text variant="caption" tone="loss" accessibilityRole="alert">
              {t('consentSaveFailed')}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  )
}

type PrivacyPromptProps = { saving: boolean; failed: boolean; onAnswer: (granted: boolean) => void; onSkip: () => void }

/** First sign-in: privacy only. Activity tracking is a separate choice in Settings. */
export function PrivacyPromptScreen({ saving, failed, onAnswer, onSkip }: PrivacyPromptProps) {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  return (
    <Screen>
      <ScreenHeader title={t('consentPrivacy')} actions={<UtilityActions />} />
      <View style={{ gap: spacing[4] }}>
        <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
          <Text>{t('consentPrivacyBody')}</Text>
          <Text variant="caption" tone="muted">
            {t('consentChangeLater')}
          </Text>
        </Card>
        {failed ? (
          <>
            <Text variant="caption" tone="loss" accessibilityRole="alert">
              {t('consentSaveFailed')}
            </Text>
            <Button title={t('continueLater')} variant="outline" fullWidth onPress={onSkip} />
          </>
        ) : null}
        <Button title={t('consentAgree')} fullWidth disabled={saving} onPress={() => onAnswer(true)} />
        <Button title={t('consentDecline')} variant="outline" fullWidth disabled={saving} onPress={() => onAnswer(false)} />
      </View>
    </Screen>
  )
}
