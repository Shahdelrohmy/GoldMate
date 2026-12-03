// Same rules as GoldRecordInput in contracts/openapi.yaml (v1.2.0), so the form never sends what the server will reject.
// Pure function: returns translation KEYS, the screen translates them.
export type PieceFormValues = { weight: string; price: string; making: string; date: string }
export type PieceFormErrors = Partial<Record<keyof PieceFormValues, string>>

export const toNumber = (text: string) => Number(text.trim().replace(',', '.'))

function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const [y, m, d] = text.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

export function validatePiece(values: PieceFormValues, today = new Date().toISOString().slice(0, 10)): PieceFormErrors {
  const errors: PieceFormErrors = {}

  const weight = toNumber(values.weight)
  if (!values.weight.trim() || !Number.isFinite(weight) || weight <= 0) errors.weight = 'requiredError'
  else if (Math.round(weight * 1000) / 1000 !== weight) errors.weight = 'errWeightDecimals'

  const price = toNumber(values.price)
  if (!values.price.trim() || !Number.isFinite(price) || price <= 0) errors.price = 'errPriceRequired'

  if (values.making.trim()) {
    const making = toNumber(values.making)
    if (!Number.isFinite(making) || making < 0) errors.making = 'errMakingInvalid'
    else if (!errors.price && making > price) errors.making = 'errMakingTooHigh'
  }

  if (!isRealDate(values.date.trim())) errors.date = 'errDateInvalid'
  else if (values.date.trim() > today) errors.date = 'errDateFuture'

  return errors
}
