import { Share, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { API_URL } from '../../api/client'
import { Button, Card, Text } from '../../components'
import { useLanguage } from '../../i18n'
import { qrColors, useTheme } from '../../theme'

// The shop's own web page: the shop shares this link or the QR, and its customers see the products and order from a browser.
// Shown for an approved shop only (the page of any other shop answers "not found").
export function ShareStorefront({ shopId }: { shopId: string }) {
  const { t, language } = useLanguage()
  const { colors, spacing, radius } = useTheme()
  const link = `${API_URL}/s/${shopId}?lang=${language}`
  return (
    <Card flat style={{ padding: spacing[4], gap: spacing[3] }}>
      <Text variant="heading">{t('shrTitle')}</Text>
      <Text variant="label" tone="muted">{t('shrBody')}</Text>
      <View style={{ alignSelf: 'center', padding: spacing[3], backgroundColor: qrColors.background, borderRadius: radius.md }}>
        <QRCode value={link} size={160} backgroundColor={qrColors.background} color={qrColors.foreground} />
      </View>
      <Text variant="caption" tone="muted" selectable style={{ textAlign: 'center', color: colors.muted }}>
        {link}
      </Text>
      <Button title={t('shrShare')} variant="outline" fullWidth onPress={() => Share.share({ message: link })} />
    </Card>
  )
}
