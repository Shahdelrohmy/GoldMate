export type PieceType = 'coin' | 'bar' | 'jewelry'
export type Karat = 24 | 21 | 18
export type PieceSource = 'verified' | 'ai' | 'manual'
export type ViewStatus = 'ready' | 'loading' | 'error' | 'empty'

export type KaratPrice = { karat: Karat; pricePerGram: number; changePct: number }

export type PricesData = {
  karats: KaratPrice[]
  ounceUsd: number
  usdEgp: number
  history: number[]
  historyChangePct: number
  /** Already formatted by the caller, e.g. "today, 10:42 AM". */
  updatedAt: string
}

export type VaultPiece = {
  id: string
  type: PieceType
  weightG: number
  karat: Karat
  price: number
  source: PieceSource
  /** Part of `price` that was making charge (EGP). Absent when the user did not enter it. */
  makingCharge?: number
  /** Purchase date, "YYYY-MM-DD". */
  date: string
  shopName?: string
  /** Path of the invoice photo in the private `invoices` bucket (<user id>/<file>). Absent when none was attached. */
  invoicePath?: string
}

export type VaultSummary = {
  totalWeightG: number
  pureWeightG: number
  totalInvested: number
  averageCostPerGram: number
  currentValue: number
  sellingValue: number
  profitLoss: number
  breakEvenPerGram: number
  returnPct: number
}

export type NewPieceInput = {
  type: PieceType
  karat: Karat
  weightG: number
  price: number
  makingCharge?: number
  date: string
  shopName?: string
  /** The invoice photo as a data URL ("data:image/jpeg;base64,..."). It is uploaded to the private invoices bucket when the piece is saved. */
  invoiceUri?: string
}

export type ZakatStatus = {
  pureGoldG: number
  nisabG: number
  aboveNisab: boolean
  ratePct?: number
  /** Texts below are already formatted by the caller. */
  periodLabel?: string
  startLabel?: string
  daysRemaining?: number
  dueAmount?: number
  /** "YYYY-MM-DD" of the newest recorded payment. */
  lastPaidOn?: string
}

export type MakingChargeInput = { weightG: number; karat: Karat; totalPrice: number }
export type MakingChargeResult = { goldValue: number; totalMaking: number; makingPerGram: number }

export type PriceCheckInput = {
  type: 'coin' | 'bar'
  karat: Karat
  weightG: number
  totalPrice: number
  makingCharge: number
}
export type PriceCheckResult = {
  status: 'ok' | 'high' | 'low'
  makingPct: number
  rangeMaxPct: number
}

export type Preferences = {
  jewelryOpinion: 'include' | 'exclude'
  priceAlerts: boolean
  zakatReminders: boolean
}

export type ShopStatus = 'pending' | 'approved' | 'rejected' | 'suspended'
export type PremiumType = 'per_piece' | 'per_gram' | 'percent'
/** per_piece and per_gram are in EGP (the API stores whole piasters); percent is a percentage (2.5 = 2.5%). */
export type ShopPremium = { type: PremiumType; value: number }
export type Shop = {
  /** The shop id from the API. Missing only in the offline mock. */
  id?: string
  status: ShopStatus
  name: string
  address: string
  phone: string
  rejectionReason: string | null
  /** Both null when the shop never set its location. */
  latitude: number | null
  longitude: number | null
  /** null until the shop sets its premium (F-19). */
  premium: ShopPremium | null
}
export type ShopFormInput = { name: string; address: string; phone: string; licenseDataUrl?: string; latitude?: number; longitude?: number }

export type PriceBoardRow = { karat: Karat; marketPerGram: number; shopPerGram: number }
export type PriceBoard = { rows: PriceBoardRow[]; premium: ShopPremium; updatedAt: string }

export type BuySellCalcInput = { weightG: number; karat: Karat; makingCharge?: number }
export type BuySellResult = {
  pureWeightG: number
  gramPrice: number
  goldValue: number
  makingCharge: number
  buyTotal: number
  sellTotal: number
  spreadPerGram: number
}

export type BreakEvenCalcInput = { weightG: number; karat: Karat; purchasePrice: number }
export type BreakEvenResult = {
  pureWeightG: number
  spreadPerGram: number
  breakEvenGram24: number
  currentGram24: number
  /** break-even minus current; positive = the price still has to rise */
  difference: number
}
