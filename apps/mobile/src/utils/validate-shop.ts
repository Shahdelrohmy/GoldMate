// Same limits as ShopInput in contracts/openapi.yaml. Pure function: returns translation KEYS.
import { normalizeDigits } from './validate-piece'

export type ShopFormValues = { name: string; address: string; phone: string; hasLicense: boolean }
export type ShopFormErrors = Partial<Record<'name' | 'address' | 'phone' | 'license', string>>

export function validateShop(values: ShopFormValues): ShopFormErrors {
  const errors: ShopFormErrors = {}
  const name = values.name.trim()
  const address = values.address.trim()
  const phone = normalizeDigits(values.phone)
  if (!name || name.length > 120) errors.name = 'errShopName'
  if (!address || address.length > 300) errors.address = 'errShopAddress'
  if (!/^\+?[\d\s-]{1,20}$/.test(phone) || phone.length > 20) errors.phone = 'errShopPhone'
  if (!values.hasLicense) errors.license = 'errShopLicense'
  return errors
}
