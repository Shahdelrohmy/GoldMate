import { createElement, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { useLanguage } from '../i18n'
import { useTheme } from '../theme'
import { Text } from './Text'

type DateFieldProps = {
  label: string
  /** "YYYY-MM-DD" */
  value: string
  onChange: (value: string) => void
  /** Last date the user may pick (default: today). */
  maximumDate?: Date
  error?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Local date -> "YYYY-MM-DD" (not toISOString: that shifts the day for users ahead of UTC, like Egypt at night). */
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fromIsoDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  return Number.isNaN(date.getTime()) ? new Date() : date
}

// Date picker: calendar dialog on Android, inline calendar on iOS, the browser's date input on web.
export function DateField({ label, value, onChange, maximumDate = new Date(), error }: DateFieldProps) {
  const { language } = useLanguage()
  const { colors, spacing, radius, layout, fontSize } = useTheme()
  const [iosOpen, setIosOpen] = useState(false)
  const current = fromIsoDate(value)
  const shown = current.toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' })
  const borderColor = error ? colors.loss : colors.border

  // Loaded only on phones: the package has no web version.
  const loadPicker = () => require('@react-native-community/datetimepicker') as typeof import('@react-native-community/datetimepicker')

  function open() {
    if (Platform.OS === 'android') {
      loadPicker().DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        maximumDate,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(toIsoDate(date))
        },
      })
    } else {
      setIosOpen((v) => !v)
    }
  }

  const box = {
    height: layout.inputHeight,
    borderWidth: layout.stroke,
    borderColor,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
  } as const

  return (
    <View style={{ marginBottom: spacing[4] }}>
      <Text variant="label" style={{ marginBottom: spacing[2] }}>
        {label}
      </Text>
      {Platform.OS === 'web' ? (
        createElement('input', {
          type: 'date',
          value,
          max: toIsoDate(maximumDate),
          'aria-label': label,
          onChange: (e: { target: { value: string } }) => e.target.value && onChange(e.target.value),
          style: { ...box, paddingInline: spacing[4], color: colors.text, fontSize: fontSize.md, colorScheme: 'dark', boxSizing: 'border-box', width: '100%' },
        })
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`} onPress={open} style={[box, { justifyContent: 'center', paddingHorizontal: spacing[4] }]}>
          <Text variant="body">{shown}</Text>
        </Pressable>
      )}
      {Platform.OS === 'ios' && iosOpen
        ? (() => {
            const Picker = loadPicker().default
            return (
              <Picker
                value={current}
                mode="date"
                display="inline"
                maximumDate={maximumDate}
                themeVariant="dark"
                onChange={(_event, date) => date && onChange(toIsoDate(date))}
              />
            )
          })()
        : null}
      {error ? (
        <Text variant="caption" tone="loss" style={{ marginTop: spacing[1] }}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}
