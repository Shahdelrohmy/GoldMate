import { createHash, randomBytes } from 'node:crypto'

// The one-time QR token of a digital invoice (F-20). Only its hash is stored (shop_invoices.token_hash).

export const DEFAULT_QR_TTL_MINUTES = 10
export const MIN_QR_TTL_MINUTES = 1
export const MAX_QR_TTL_MINUTES = 60

/** 32 random bytes, safe to put in a QR code. */
export function newInvoiceToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashInvoiceToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** The Admin value when it is a whole number of minutes from 1 to 60, otherwise the default. */
export function qrTtlMinutes(setting: unknown): number {
  const valid =
    typeof setting === 'number' &&
    Number.isInteger(setting) &&
    setting >= MIN_QR_TTL_MINUTES &&
    setting <= MAX_QR_TTL_MINUTES
  return valid ? setting : DEFAULT_QR_TTL_MINUTES
}
