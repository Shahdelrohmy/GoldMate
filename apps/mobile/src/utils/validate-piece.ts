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

// ---- Dates: the user types DAY-MONTH-YEAR (03-12-2026); the API gets "YYYY-MM-DD". ----
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toAsciiDigits = (text: string) =>
  text.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))

/** Shows digits the way the app language does: Arabic digits in Arabic, 0-9 in English. */
export function localizeDigits(text: string, language: 'ar' | 'en'): string {
  const ascii = toAsciiDigits(text)
  return language === 'ar' ? ascii.replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]) : ascii
}

/** While typing: keep digits only and add the dashes by itself ("03122026" -> "03-12-2026"). */
export function formatDateInput(text: string, language: 'ar' | 'en'): string {
  const d = toAsciiDigits(text).replace(/\D/g, '').slice(0, 8)
  const out = d.slice(0, 2) + (d.length > 2 ? `-${d.slice(2, 4)}` : '') + (d.length > 4 ? `-${d.slice(4)}` : '')
  return localizeDigits(out, language)
}

/** "YYYY-MM-DD" -> "DD-MM-YYYY" (ASCII digits; use localizeDigits to show it). */
export function toDisplayDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}-${m}-${y}` : iso
}

/** What the user typed -> "YYYY-MM-DD", or null when it is not a real date. Also accepts "/" or "." and the old YYYY-MM-DD. */
export function parseDisplayDate(text: string): string | null {
  const t = toAsciiDigits(text).trim().replace(/[/.]/g, '-')
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  const display = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(t)
  const parts = iso ? [iso[1], iso[2], iso[3]] : display ? [display[3], display[2], display[1]] : null
  if (!parts) return null
  const [y, m, d] = parts
  const out = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  return isRealDate(out) ? out : null
}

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
  const values: PieceFormValues = { weight: normalizeDigits(raw.weight), price: normalizeDigits(raw.price), making: normalizeDigits(raw.making), date: raw.date }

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

  const isoDate = parseDisplayDate(values.date)
  if (!isoDate) errors.date = 'errDateInvalid'
  else if (isoDate > today) errors.date = 'errDateFuture'

  return errors
}
