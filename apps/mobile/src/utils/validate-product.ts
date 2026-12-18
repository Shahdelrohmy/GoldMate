// Same rules as ShopProductInput in contracts/openapi.yaml: name 1-120 chars, weight_g >= 0.001. Weight has at most 3 decimals.
// Pure function: returns translation KEYS, the screen translates them.
import { normalizeDigits, toNumber } from './validate-piece'

export type ProductFormValues = { name: string; weight: string }
export type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>

export function validateProduct({ name, weight }: ProductFormValues): ProductFormErrors {
  const errors: ProductFormErrors = {}
  if (name.trim().length === 0 || name.trim().length > 120) errors.name = 'errProductName'
  const text = normalizeDigits(weight).replace(',', '.')
  const decimals = (text.split('.')[1] ?? '').length
  const value = toNumber(weight)
  if (text === '' || !Number.isFinite(value) || value < 0.001 || decimals > 3) errors.weight = 'errProductWeight'
  return errors
}
