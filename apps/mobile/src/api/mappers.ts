// Contract (snake_case, piasters) -> screen types (camelCase, EGP). Display conversion only, no gold math.
import type { Language } from '../i18n'
import type { PricesData, VaultPiece, VaultSummary, ZakatStatus } from '../types'
import type { GoldRecord, PriceHistory, PriceSnapshot, VaultSummaryDto, ZakatStatusDto } from './contract'

const egp = (piasters: number) => piasters / 100
const locale = (language: Language) => (language === 'ar' ? 'ar-EG' : 'en-US')

function changePct(history?: PriceHistory): number {
  const points = history?.points ?? []
  if (points.length < 2) return 0
  const first = points[0].gram_price_piasters
  const last = points[points.length - 1].gram_price_piasters
  return first === 0 ? 0 : ((last - first) / first) * 100
}

export function toPricesData(
  latest: PriceSnapshot,
  histories: Record<'24' | '21' | '18', PriceHistory | undefined>,
  language: Language,
): PricesData {
  const history24 = histories['24']
  return {
    karats: (['24', '21', '18'] as const).map((k) => ({
      karat: Number(k) as 24 | 21 | 18,
      pricePerGram: egp(latest.gram_price_piasters[k]),
      changePct: changePct(histories[k]),
    })),
    ounceUsd: latest.ounce_usd,
    usdEgp: latest.usd_egp,
    history: (history24?.points ?? []).map((p) => egp(p.gram_price_piasters)),
    historyChangePct: changePct(history24),
    updatedAt: new Date(latest.fetched_at).toLocaleString(locale(language), {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }),
  }
}

const sourceMap = { manual: 'manual', ai_extracted_reviewed: 'ai', shop_verified: 'verified' } as const

export function toVaultPiece(record: GoldRecord): VaultPiece {
  return {
    id: record.id,
    type: record.piece_type,
    weightG: record.weight_g,
    karat: record.karat,
    price: egp(record.price_piasters),
    source: sourceMap[record.source],
    makingCharge: record.making_charge_piasters != null ? egp(record.making_charge_piasters) : undefined,
    date: record.purchased_on,
    shopName: record.shop_name ?? undefined,
    invoicePath: record.invoice_image_path ?? undefined,
  }
}

export function toVaultSummary(dto: VaultSummaryDto): VaultSummary {
  return {
    totalWeightG: dto.total_weight_g,
    pureWeightG: dto.pure_weight_g,
    totalInvested: egp(dto.total_invested_piasters),
    averageCostPerGram: egp(dto.average_cost_per_gram_piasters ?? 0),
    currentValue: egp(dto.current_value_piasters),
    sellingValue: egp(dto.selling_value_piasters),
    profitLoss: egp(dto.profit_loss_piasters),
    breakEvenPerGram: egp(dto.break_even_price_per_gram_piasters ?? 0),
    returnPct: dto.return_pct ?? 0,
  }
}

// Hijri text for the zakat screen. If the phone cannot format Hijri dates, we show the raw "YYYY-MM-DD" from the API.
function hijriLabel(gregorian: string | null | undefined, raw: string | null | undefined, language: Language): string | undefined {
  if (gregorian) {
    try {
      const tag = `${locale(language)}-u-ca-islamic-umalqura`
      return new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(gregorian))
    } catch {
      // fall through to the raw value
    }
  }
  return raw ?? undefined
}

export function toZakatStatus(dto: ZakatStatusDto, language: Language): ZakatStatus {
  const base: ZakatStatus = {
    pureGoldG: dto.pure_weight_g,
    nisabG: dto.nisab_g,
    aboveNisab: dto.above_nisab,
    lastPaidOn: dto.last_paid_on ?? undefined,
  }
  if (!dto.above_nisab) return base
  const start = hijriLabel(dto.hawl_start_gregorian, dto.hawl_start_hijri, language)
  // The API sends the hawl end (contract 1.4.0). Older mock files only have days_remaining, so keep that as a fallback.
  const end =
    hijriLabel(dto.hawl_end_gregorian, dto.hawl_end_hijri, language) ??
    (dto.days_remaining != null
      ? new Date(Date.now() + dto.days_remaining * 86_400_000).toLocaleDateString(locale(language), {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : undefined)
  return {
    ...base,
    ratePct: dto.rate_pct,
    periodLabel: start && end ? `${start} — ${end}` : start,
    startLabel: start,
    daysRemaining: dto.days_remaining ?? undefined,
    dueAmount: dto.zakat_due_piasters != null ? egp(dto.zakat_due_piasters) : undefined,
  }
}
