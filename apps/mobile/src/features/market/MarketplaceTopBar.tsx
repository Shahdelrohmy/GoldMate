import { View } from 'react-native'
import { Input, OptionChips } from '../../components'
import { useLanguage } from '../../i18n'
import { useTheme } from '../../theme'

export type MarketSegment = 'products' | 'offers' | 'shops'

type MarketplaceTopBarProps = {
  query: string
  onQueryChange: (text: string) => void
  segment: MarketSegment
  onSegmentChange: (segment: MarketSegment) => void
}

// Search box + the three parts of the Marketplace: products, offers and shops.
export function MarketplaceTopBar({ query, onQueryChange, segment, onSegmentChange }: MarketplaceTopBarProps) {
  const { t } = useLanguage()
  const { spacing } = useTheme()
  return (
    <View style={{ marginBottom: spacing[2] }}>
      <Input
        label={t('mktSearchLabel')}
        value={query}
        onChangeText={onQueryChange}
        placeholder={segment === 'shops' ? t('mktSearchShops') : t('mktSearchProducts')}
        returnKeyType="search"
        autoCorrect={false}
        maxLength={60}
      />
      <OptionChips
        variant="segmented"
        value={segment}
        onChange={onSegmentChange}
        options={[
          { id: 'products', label: t('mktSegProducts') },
          { id: 'offers', label: t('mktSegOffers') },
          { id: 'shops', label: t('mktSegShops') },
        ]}
      />
    </View>
  )
}
