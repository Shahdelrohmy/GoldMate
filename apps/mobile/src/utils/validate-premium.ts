// The premium a shop adds on top of the gold value (F-19). Pure function: returns a translation KEY or null.
// Contract: ShopPremium.value is a number >= 0. Money premiums are whole piasters, so EGP is allowed up to 2 decimals.
import { toNumber } from './validate-piece'

export function validatePremiumValue(text: string): string | null {
  const value = toNumber(text)
  if (!text.trim() || !Number.isFinite(value) || value < 0) return 'errPremiumInvalid'
  if (Math.round(value * 100) / 100 !== value) return 'errPremiumInvalid'
  return null
}
