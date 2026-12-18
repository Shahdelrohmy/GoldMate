import type { TFunction } from 'i18next'
import type { Language } from '../../i18n'
import type { ShopPremium } from '../../api/marketplace'
import { formatNumber } from '../../utils/format'

// Display-only helpers. The Backend does all price and comparison math (AGENTS.md); nothing here calculates a price.

/** Piasters -> "EGP 1,234.50". */
export const moneyFromPiasters = (piasters: number, t: TFunction, language: Language) =>
  t('money', { value: formatNumber(piasters / 100, language, 2) })

export const gramsText = (grams: number, t: TFunction, language: Language) =>
  t('weightValue', { value: formatNumber(grams, language, Math.min((String(grams).split('.')[1] ?? '').length, 3)) })

export function premiumText(premium: ShopPremium | null, t: TFunction, language: Language): string {
  if (!premium) return t('mktPremiumNotSet')
  // per_piece and per_gram are whole piasters; percent is already a percentage.
  const value = premium.type === 'percent' ? formatNumber(premium.value, language, 2) : formatNumber(premium.value / 100, language, 2)
  return t(`mktPremium_${premium.type}`, { value })
}

export const shortDate = (iso: string, language: Language) =>
  new Date(iso).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export const stars = (rating: number) => '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating))
