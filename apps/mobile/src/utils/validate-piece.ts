// Same rules as GoldRecordInput in contracts/openapi.yaml (v1.2.0), so the form never sends what the server will reject.
// Pure function: returns translation KEYS, the screen translates them.
export type PieceFormValues = { weight: string; price: string; making: string; date: string }
export type PieceFormErrors = Partial<Record<keyof PieceFormValues, string>>

// Arabic keyboards type ٠-٩ and the Arabic decimal mark ٫. Convert them so "١٢٫٥" is read as 12.5.
export function normalizeDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    .trim()
}

export const toNumber = (text: string) => Number(normalizeDigits(text).replace(',', '.'))

function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const [y, m, d] = text.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Today as "YYYY-MM-DD" in the phone's local time (toISOString would give the UTC day). */
export function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function validatePiece(raw: PieceFormValues, today = localToday()): PieceFormErrors {
  const errors: PieceFormErrors = {}
  const values: PieceFormValues = { weight: normalizeDigits(raw.weight), price: normalizeDigits(raw.price), making: normalizeDigits(raw.making), date: normalizeDigits(raw.date) }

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
