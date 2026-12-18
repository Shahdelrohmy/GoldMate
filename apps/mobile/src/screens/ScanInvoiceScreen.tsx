import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { Button, Card, Icon, Screen, ScreenHeader, StatePanel, Text, UtilityActions } from '../components'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'

type ScanInvoiceScreenProps = {
  onBack: () => void
  /** Adds the piece to the Vault. Resolves with the new piece id; rejects with an object that has `reason`. */
  onRedeem: (token: string) => Promise<string>
  onViewPiece: (id: string) => void
}

type ScanState = { kind: 'scanning' } | { kind: 'processing' } | { kind: 'success'; pieceId: string } | { kind: 'error'; reasonKey: string }

// S6b (F-10): the customer scans the shop's invoice QR. The QR holds only the one-time token; the server adds the piece once.
// The token is never shown, logged or stored by the app.
export function ScanInvoiceScreen({ onBack, onRedeem, onViewPiece }: ScanInvoiceScreenProps) {
  const { t } = useLanguage()
  const { colors, spacing, radius } = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [state, setState] = useState<ScanState>({ kind: 'scanning' })
  // The camera can report the same code many times a second: take the first one only, until the user scans again.
  const busy = useRef(false)

  const header = <ScreenHeader title={t('scanTitle')} onBack={onBack} backLabel={t('back')} actions={<UtilityActions />} />

  async function onScanned(token: string) {
    if (busy.current) return
    busy.current = true
    setState({ kind: 'processing' })
    try {
      setState({ kind: 'success', pieceId: await onRedeem(token) })
    } catch (error) {
      setState({ kind: 'error', reasonKey: (error as { reason?: string }).reason ?? 'scanErr_unknown' })
    }
  }

  function scanAgain() {
    busy.current = false
    setState({ kind: 'scanning' })
  }

  if (!permission) return <Screen>{header}<StatePanel kind="loading" title={t('loading')} /></Screen>

  if (!permission.granted) {
    return (
      <Screen>
        {header}
        <StatePanel
          kind="empty"
          icon="camera"
          title={t('scanPermissionTitle')}
          body={t('scanPermissionBody')}
          actionLabel={t('scanAllow')}
          onAction={() => void requestPermission()}
        />
      </Screen>
    )
  }

  if (state.kind === 'success') {
    return (
      <Screen>
        {header}
        <Card flat style={{ padding: spacing[6], alignItems: 'center', gap: spacing[3] }}>
          <Icon name="check" size={40} color={colors.successText} />
          <Text variant="heading" style={{ textAlign: 'center' }}>
            {t('scanSuccessTitle')}
          </Text>
          <Text variant="label" tone="muted" style={{ textAlign: 'center' }}>
            {t('scanSuccessBody')}
          </Text>
          <Button title={t('scanViewPiece')} fullWidth onPress={() => onViewPiece(state.pieceId)} />
          <Button title={t('scanAgain')} variant="outline" fullWidth onPress={scanAgain} />
        </Card>
      </Screen>
    )
  }

  if (state.kind === 'error') {
    return (
      <Screen>
        {header}
        <StatePanel kind="error" title={t(state.reasonKey)} actionLabel={t('scanAgain')} onAction={scanAgain} />
      </Screen>
    )
  }

  return (
    <Screen>
      {header}
      <Text variant="label" tone="muted" style={{ marginBottom: spacing[3] }}>
        {t('scanHint')}
      </Text>
      <View style={{ aspectRatio: 1, overflow: 'hidden', borderRadius: radius.card, backgroundColor: colors.cardRaised }}>
        {/* Only render the camera while this screen is the one in use; the preview is not kept running during processing. */}
        {state.kind === 'scanning' ? (
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => void onScanned(data)}
          />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="label" tone="muted">
              {t('scanProcessing')}
            </Text>
          </View>
        )}
      </View>
    </Screen>
  )
}
