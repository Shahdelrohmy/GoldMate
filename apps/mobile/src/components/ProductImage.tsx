import { Image } from 'expo-image'
import { View } from 'react-native'
import { useTheme } from '../theme'
import { Icon, type IconName } from './Icon'

type ProductImageProps = {
  /** Public photo URL, or null/undefined: a gold icon is shown instead. */
  uri?: string | null
  /** Icon shown without a photo. */
  fallback?: IconName
  size?: number
  /** Fill the width of the parent instead of a square of `size`. Needs `height`. */
  fill?: boolean
  height?: number
  /** Screen reader text (translated by the caller). */
  label?: string
}

// A product or offer photo with a soft gold placeholder when the shop did not upload one.
export function ProductImage({ uri, fallback = 'jewelry', size = 56, fill = false, height, label }: ProductImageProps) {
  const { colors, radius } = useTheme()
  const box = fill ? { width: '100%' as const, height: height ?? size } : { width: size, height: size }
  return (
    <View
      accessibilityRole={uri ? 'image' : undefined}
      accessibilityLabel={uri ? label : undefined}
      style={[box, { borderRadius: radius.md, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }]}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
      ) : (
        <Icon name={fallback} size={Math.round((fill ? (height ?? size) : size) * 0.45)} color={colors.goldSoft} />
      )}
    </View>
  )
}
