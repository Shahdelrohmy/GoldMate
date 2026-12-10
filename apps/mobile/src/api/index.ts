// The ONLY place screens get data from. EXPO_PUBLIC_USE_MOCK=true -> JSON files in ./mock, otherwise the Node API.
// Both modes return the same screen types, so switching the flag never changes a screen.
import type { Language } from '../i18n'
import { supabase } from '../lib/supabase'
import type {
  BreakEvenCalcInput,
  BreakEvenResult,
  BuySellCalcInput,
  BuySellResult,
  MakingChargeInput,
  MakingChargeResult,
  NewPieceInput,
  PriceCheckInput,
  PriceCheckResult,
  PricesData,
  VaultPiece,
  VaultSummary,
  ZakatStatus,
} from '../types'
import { apiFetch, USE_MOCK } from './client'
import type {
  BreakEvenDto,
  BuySellDto,
  GoldRecord,
  GoldRecordInput,
  HistoryRange,
  MakingChargeDto,
  PriceCheckDto,
  PriceHistory,
  PriceSnapshot,
  VaultSummaryDto,
  ZakatPaymentInput,
  ZakatStatusDto,
} from './contract'
import { toPricesData, toVaultPiece, toVaultSummary, toZakatStatus } from './mappers'
import mockCalcSettings from './mock/calculators-settings.json'
import mockLatest from './mock/prices-latest.json'
import mockPriceRanges from './mock/price-check-range.json'
import mockRecords from './mock/vault-records.json'
import mockSummary from './mock/vault-summary.json'
import mockZakatAbove from './mock/zakat-above.json'
import mockZakatBelow from './mock/zakat-below.json'

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms))
const toPiasters = (egp: number) => Math.round(egp * 100)

// ---------- Prices (F-07) ----------
function mockHistory(karat: '24' | '21' | '18', range: HistoryRange): PriceHistory {
  const base = (mockLatest as PriceSnapshot).gram_price_piasters[karat]
  const count = { '1W': 7, '1M': 30, '3M': 13, '1Y': 12 }[range]
  const now = Date.now()
  const step = { '1W': 1, '1M': 1, '3M': 7, '1Y': 30 }[range] * 86_400_000
  const points = Array.from({ length: count }, (_, i) => ({
    at: new Date(now - (count - 1 - i) * step).toISOString(),
    gram_price_piasters: Math.round(base * (0.96 + (i / (count - 1)) * 0.04 + Math.sin(i) * 0.004)),
  }))
  return { karat: Number(karat), points }
}

export async function getLatestPrices(language: Language, range: HistoryRange = '1M'): Promise<PricesData> {
  const karats = ['24', '21', '18'] as const
  if (USE_MOCK) {
    await delay()
    const histories = Object.fromEntries(karats.map((k) => [k, mockHistory(k, range)])) as Record<(typeof karats)[number], PriceHistory>
    return toPricesData(mockLatest as PriceSnapshot, histories, language)
  }
  const latest = await apiFetch<PriceSnapshot>('/prices/latest')
  // /prices/history is not merged yet (B2, W2). Until then the chart is simply empty.
  const entries = await Promise.all(
    karats.map(async (k) => {
      try {
        return [k, await apiFetch<PriceHistory>(`/prices/history?karat=${k}&range=${range}`)] as const
      } catch {
        return [k, undefined] as const
      }
    }),
  )
  return toPricesData(latest, Object.fromEntries(entries) as Record<(typeof karats)[number], PriceHistory | undefined>, language)
}

// ---------- Vault (F-08, F-09, F-13) ----------
let mockVault: GoldRecord[] = [...(mockRecords as GoldRecord[])]

export async function getVaultRecords(): Promise<VaultPiece[]> {
  if (USE_MOCK) {
    await delay()
    return mockVault.map(toVaultPiece)
  }
  return (await apiFetch<GoldRecord[]>('/vault/records')).map(toVaultPiece)
}

/** One piece for the details screen. Throws ApiError 404 (real mode) or Error (mock) when it does not exist. */
export async function getVaultRecord(id: string): Promise<VaultPiece> {
  if (USE_MOCK) {
    await delay()
    const record = mockVault.find((r) => r.id === id)
    if (!record) throw new Error('not_found')
    return toVaultPiece(record)
  }
  return toVaultPiece(await apiFetch<GoldRecord>(`/vault/records/${encodeURIComponent(id)}`))
}

export async function getVaultSummary(): Promise<VaultSummary> {
  if (USE_MOCK) {
    await delay()
    return toVaultSummary(mockSummary as VaultSummaryDto)
  }
  return toVaultSummary(await apiFetch<VaultSummaryDto>('/vault/summary'))
}

const INVOICE_TYPES: Record<string, { ext: string; mime: string }> = {
  jpg: { ext: 'jpg', mime: 'image/jpeg' },
  jpeg: { ext: 'jpg', mime: 'image/jpeg' },
  png: { ext: 'png', mime: 'image/png' },
  webp: { ext: 'webp', mime: 'image/webp' },
}

/**
 * Uploads one invoice photo to the private `invoices` bucket as <user id>/<random name>. Returns that path.
 * `dataUrl` is "data:<mime>;base64,<bytes>" (the picker gives the photo as base64: reading a file:// uri through
 * fetch() returned a broken 14-byte file, and storage-js cannot read React Native's FormData).
 * The user's own token is used, so the storage policy only allows their own folder. Never logs the image or its path.
 */
async function uploadInvoice(dataUrl: string): Promise<string> {
  if (!supabase) throw new Error('Sign in is needed to upload an invoice')
  const { data } = await supabase.auth.getUser()
  if (!data.user) throw new Error('Sign in is needed to upload an invoice')
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl)
  if (!match) throw new Error('The invoice photo must be a JPG, PNG or WebP image')
  const [, mime, base64] = match
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  if (bytes.length < 100) throw new Error('The invoice photo could not be read')
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const path = `${data.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
  const { error } = await supabase.storage.from('invoices').upload(path, bytes.buffer, { contentType: mime })
  if (error) throw error
  return path
}

export async function addVaultRecord(piece: NewPieceInput): Promise<void> {
  // Real mode: upload first. If the upload fails nothing is saved and the screen shows the error, so the user can retry.
  const invoicePath = !USE_MOCK && piece.invoiceUri ? await uploadInvoice(piece.invoiceUri) : null
  const body: GoldRecordInput = {
    piece_type: piece.type,
    karat: piece.karat,
    weight_g: piece.weightG,
    price_piasters: toPiasters(piece.price),
    making_charge_piasters: piece.makingCharge != null ? toPiasters(piece.makingCharge) : null,
    purchased_on: piece.date,
    shop_name: piece.shopName ?? null,
    invoice_image_path: invoicePath,
  }
  if (USE_MOCK) {
    await delay()
    mockVault = [...mockVault, { ...body, id: String(Date.now()), source: 'manual', created_at: new Date().toISOString() }]
    return
  }
  try {
    await apiFetch<GoldRecord>('/vault/records', { method: 'POST', body })
  } catch (error) {
    // The record was not saved, so do not leave its image behind without an owner record.
    if (invoicePath && supabase) await supabase.storage.from('invoices').remove([invoicePath]).catch(() => {})
    throw error
  }
}

// ---------- Account rights (F-05) ----------
/** All my data as JSON text. Mock mode has no server, so it answers with a small placeholder. */
export async function exportMyData(): Promise<string> {
  if (USE_MOCK) return JSON.stringify({ note: 'Mock mode: no server data' }, null, 2)
  return JSON.stringify(await apiFetch<unknown>('/me/export'), null, 2)
}

/** Deletes the account and all its data on the server. Cannot be undone. */
export async function deleteMyAccount(): Promise<void> {
  if (USE_MOCK) return
  await apiFetch<void>('/me', { method: 'DELETE' })
}

// ---------- Invoice photo ----------
const INVOICE_URL_SECONDS = 600

/** A temporary link (10 minutes) to see one invoice photo. The bucket is private: only the owner can create it. Null when it cannot be shown. */
export async function getInvoiceUrl(path: string): Promise<string | null> {
  if (USE_MOCK || !supabase) return null
  const { data, error } = await supabase.storage.from('invoices').createSignedUrl(path, INVOICE_URL_SECONDS)
  return error ? null : data.signedUrl
}

// ---------- Consents (F-05) ----------
/** Whether activity tracking is allowed now (newest row wins). Mock mode keeps nothing on a server: false. */
export async function getActivityConsent(): Promise<boolean> {
  if (USE_MOCK) return false
  const dto = await apiFetch<{ consents: { consent_type: string; granted: boolean }[] }>('/me/consents')
  return dto.consents.find((c) => c.consent_type === 'activity_tracking')?.granted ?? false
}

/** Appends one consent row. The server sets the policy version itself. */
export async function setActivityConsent(granted: boolean): Promise<void> {
  if (USE_MOCK) return
  await apiFetch('/me/consents', { method: 'POST', body: { consent_type: 'activity_tracking', granted } })
}

// ---------- Zakat (F-14) ----------
// In mock mode the zakat screen can show both states (the Settings/dev switch is not needed any more).
let mockLastPaidOn: string | null = null

export async function getZakatStatus(language: Language, mockAboveNisab = true): Promise<ZakatStatus> {
  if (USE_MOCK) {
    await delay()
    const dto = (mockAboveNisab ? mockZakatAbove : mockZakatBelow) as ZakatStatusDto
    return toZakatStatus({ ...dto, last_paid_on: mockLastPaidOn }, language)
  }
  return toZakatStatus(await apiFetch<ZakatStatusDto>('/zakat/status'), language)
}

/** Today's date in Egypt as "YYYY-MM-DD". The API rejects a date in the future, so a phone in another time zone must not run ahead. */
function todayInEgypt(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

/**
 * "I paid zakat": saves the payment date (today) and the amount in EGP. POST /zakat/payments (W3, B2).
 * ⚠️ The body follows the plan ("date and amount"). Check it against contracts/openapi.yaml 1.7.0 when the TL merges it.
 */
export async function recordZakatPayment(amountEgp: number): Promise<void> {
  const body: ZakatPaymentInput = { paid_on: todayInEgypt(), amount_piasters: toPiasters(amountEgp) }
  if (USE_MOCK) {
    await delay()
    mockLastPaidOn = body.paid_on
    return
  }
  await apiFetch('/zakat/payments', { method: 'POST', body })
}

// ---------- Calculators (F-15) and Price Check (F-16) ----------
// MOCK MODE ONLY: tiny local math so the screens react to input. Real calculation lives in services/api/src/domain.
export async function calculateMakingCharge(input: MakingChargeInput): Promise<MakingChargeResult> {
  if (USE_MOCK) {
    await delay(150)
    const rate = (mockLatest as PriceSnapshot).gram_price_piasters[String(input.karat) as '24' | '21' | '18'] / 100
    const goldValue = input.weightG * rate
    const totalMaking = Math.max(input.totalPrice - goldValue, 0)
    return { goldValue, totalMaking, makingPerGram: totalMaking / input.weightG }
  }
  const dto = await apiFetch<MakingChargeDto>('/calculators/making-charge', {
    method: 'POST',
    body: { weight_g: input.weightG, karat: input.karat, total_price_piasters: toPiasters(input.totalPrice) },
  })
  return {
    goldValue: dto.gold_value_piasters / 100,
    totalMaking: dto.total_making_piasters / 100,
    makingPerGram: dto.making_per_gram_piasters / 100,
  }
}

export async function checkPrice(input: PriceCheckInput): Promise<PriceCheckResult> {
  if (USE_MOCK) {
    await delay(150)
    const rate = (mockLatest as PriceSnapshot).gram_price_piasters[String(input.karat) as '24' | '21' | '18'] / 100
    const range = mockPriceRanges[input.type]
    const makingPct = (input.makingCharge / (input.weightG * rate)) * 100
    const status = makingPct < range.min ? 'low' : makingPct > range.max ? 'high' : 'ok'
    return { status, makingPct, rangeMaxPct: range.max }
  }
  const dto = await apiFetch<PriceCheckDto>('/price-check', {
    method: 'POST',
    body: {
      piece_type: input.type,
      karat: input.karat,
      weight_g: input.weightG,
      total_price_piasters: toPiasters(input.totalPrice),
      making_charge_piasters: toPiasters(input.makingCharge),
    },
  })
  return { status: dto.status, makingPct: dto.making_pct, rangeMaxPct: dto.range_max_pct }
}

// Buy/Sell (F-15). Mock mode only: tiny local math so the screen reacts. The real numbers come from the API (domain/).
export async function calculateBuySell(input: BuySellCalcInput): Promise<BuySellResult> {
  if (USE_MOCK) {
    await delay(150)
    const prices = (mockLatest as PriceSnapshot).gram_price_piasters
    const gramPrice = prices[String(input.karat) as '24' | '21' | '18'] / 100
    const spreadPerGram = mockCalcSettings.spread_piasters_per_gram / 100
    const pureWeightG = (input.weightG * input.karat) / 24
    const goldValue = input.weightG * gramPrice
    const makingCharge = input.makingCharge ?? 0
    return {
      pureWeightG,
      gramPrice,
      goldValue,
      makingCharge,
      buyTotal: goldValue + makingCharge,
      sellTotal: Math.max(pureWeightG * (prices['24'] / 100 - spreadPerGram), 0),
      spreadPerGram,
    }
  }
  const dto = await apiFetch<BuySellDto>('/calculators/buy-sell', {
    method: 'POST',
    body: {
      weight_g: input.weightG,
      karat: input.karat,
      making_charge_piasters: input.makingCharge != null ? toPiasters(input.makingCharge) : null,
    },
  })
  return {
    pureWeightG: dto.pure_weight_g,
    gramPrice: dto.gram_price_piasters / 100,
    goldValue: dto.gold_value_piasters / 100,
    makingCharge: dto.making_charge_piasters / 100,
    buyTotal: dto.buy_total_piasters / 100,
    sellTotal: dto.sell_total_piasters / 100,
    spreadPerGram: dto.spread_piasters_per_gram / 100,
  }
}

// Break-even (F-15). Same rule: the mock math is only for trying the screen.
export async function calculateBreakEven(input: BreakEvenCalcInput): Promise<BreakEvenResult> {
  if (USE_MOCK) {
    await delay(150)
    const current = (mockLatest as PriceSnapshot).gram_price_piasters['24'] / 100
    const spreadPerGram = mockCalcSettings.spread_piasters_per_gram / 100
    const pureWeightG = (input.weightG * input.karat) / 24
    const breakEvenGram24 = input.purchasePrice / pureWeightG + spreadPerGram
    return { pureWeightG, spreadPerGram, breakEvenGram24, currentGram24: current, difference: breakEvenGram24 - current }
  }
  const dto = await apiFetch<BreakEvenDto>('/calculators/break-even', {
    method: 'POST',
    body: { weight_g: input.weightG, karat: input.karat, purchase_price_piasters: toPiasters(input.purchasePrice) },
  })
  return {
    pureWeightG: dto.pure_weight_g,
    spreadPerGram: dto.spread_piasters_per_gram / 100,
    breakEvenGram24: dto.break_even_gram24_piasters / 100,
    currentGram24: dto.current_gram24_piasters / 100,
    difference: dto.difference_piasters / 100,
  }
}
