// Shop registration, review status, premium and price board (F-18, F-19).
// EXPO_PUBLIC_USE_MOCK_SHOPS=false (or USE_MOCK=false) calls the real API; otherwise the shop lives only on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { PriceBoard, Shop, ShopFormInput, ShopPremium, ShopStatus } from '../types'
import { apiFetch, ApiError, USE_MOCK } from './client'
import type { PriceBoardDto, ShopDto } from './contract'
import mockPriceBoard from './mock/price-board.json'
import { uploadImage } from './upload'

export const MOCK_SHOPS = USE_MOCK || process.env.EXPO_PUBLIC_USE_MOCK_SHOPS !== 'false'
const MOCK_KEY = '@goldmate_mock_shop:'

// Display conversion only: money premiums are whole piasters in the API and EGP on screen.
const toEgp = (piasters: number) => piasters / 100
const toPiasters = (egp: number) => Math.round(egp * 100)

const fromDtoPremium = (premium: ShopDto['premium']): ShopPremium | null =>
  premium ? { type: premium.type, value: premium.type === 'percent' ? premium.value : toEgp(premium.value) } : null
const toDtoPremium = (premium: ShopPremium) => ({ type: premium.type, value: premium.type === 'percent' ? premium.value : toPiasters(premium.value) })

const toShop = (dto: ShopDto): Shop => ({
  id: dto.id,
  status: dto.status,
  name: dto.name,
  address: dto.address,
  phone: dto.phone,
  rejectionReason: dto.rejection_reason,
  latitude: dto.latitude ?? null,
  longitude: dto.longitude ?? null,
  premium: fromDtoPremium(dto.premium),
})

async function readMock(owner: string): Promise<Shop | null> {
  const raw = await AsyncStorage.getItem(MOCK_KEY + owner)
  if (!raw) return null
  // Shops saved before W4 have no location or premium fields.
  const saved = JSON.parse(raw) as Partial<Shop> & Pick<Shop, 'status' | 'name' | 'address' | 'phone' | 'rejectionReason'>
  return { ...saved, latitude: saved.latitude ?? null, longitude: saved.longitude ?? null, premium: saved.premium ?? null }
}

async function writeMock(owner: string, shop: Shop): Promise<Shop> {
  await AsyncStorage.setItem(MOCK_KEY + owner, JSON.stringify(shop))
  return shop
}

/** My shop, or null when I have not registered one. `owner` only separates users in mock mode. */
export async function getMyShop(owner: string): Promise<Shop | null> {
  if (MOCK_SHOPS) return readMock(owner)
  try {
    return toShop(await apiFetch<ShopDto>('/shops/me'))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

/**
 * Creates my shop (no `existing`) or edits a pending/rejected one. Editing a rejected shop sends it back to review.
 * The license photo is uploaded first; on edit it is only sent when the user picked a new one.
 * Location (M-4): latitude and longitude go together or not at all, as the contract says.
 */
export async function saveMyShop(owner: string, input: ShopFormInput, existing: Shop | null): Promise<Shop> {
  const hasLocation = input.latitude !== undefined && input.longitude !== undefined
  if (MOCK_SHOPS) {
    return writeMock(owner, {
      status: 'pending',
      name: input.name,
      address: input.address,
      phone: input.phone,
      rejectionReason: null,
      latitude: hasLocation ? input.latitude! : (existing?.latitude ?? null),
      longitude: hasLocation ? input.longitude! : (existing?.longitude ?? null),
      premium: existing?.premium ?? null,
    })
  }
  const licensePath = input.licenseDataUrl ? await uploadImage('licenses', input.licenseDataUrl) : undefined
  const body = {
    name: input.name,
    address: input.address,
    phone: input.phone,
    ...(hasLocation ? { latitude: input.latitude, longitude: input.longitude } : {}),
    ...(licensePath ? { license_path: licensePath } : {}),
  }
  return toShop(await apiFetch<ShopDto>(existing ? '/shops/me' : '/shops', { method: existing ? 'PATCH' : 'POST', body }))
}

/** PUT /shops/me/premium (approved shop). Money values are EGP here and go out as whole piasters. */
export async function setShopPremium(owner: string, premium: ShopPremium): Promise<Shop> {
  if (MOCK_SHOPS) {
    const shop = await readMock(owner)
    if (!shop) throw new ApiError(404, 'not_found', 'No shop')
    return writeMock(owner, { ...shop, premium })
  }
  return toShop(await apiFetch<ShopDto>('/shops/me/premium', { method: 'PUT', body: toDtoPremium(premium) }))
}

const KARATS = [24, 21, 18] as const

/**
 * GET /shops/me/price-board. Throws ApiError 409 premium_not_set before the premium is set and 404 price_unavailable without a price.
 * Mock mode returns fixed numbers (the app never does gold math), so they do not follow the premium typed on the phone.
 */
export async function getPriceBoard(owner: string, locale: string): Promise<PriceBoard> {
  let dto: PriceBoardDto
  if (MOCK_SHOPS) {
    const shop = await readMock(owner)
    if (!shop?.premium) throw new ApiError(409, 'premium_not_set', 'Premium is not set')
    dto = mockPriceBoard as PriceBoardDto
  } else {
    dto = await apiFetch<PriceBoardDto>('/shops/me/price-board')
  }
  return {
    rows: KARATS.map((karat) => ({
      karat,
      marketPerGram: toEgp(dto.gram_price_piasters[String(karat)]),
      shopPerGram: toEgp(dto.shop_gram_price_piasters[String(karat)]),
    })),
    premium: fromDtoPremium(dto.premium)!,
    updatedAt: new Date(dto.fetched_at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
  }
}

/** Mock only: stands in for the Admin, so every status can be tried on the phone. */
export async function simulateShopReview(owner: string, status: ShopStatus, reason: string | null): Promise<void> {
  const shop = await readMock(owner)
  if (MOCK_SHOPS && shop) await writeMock(owner, { ...shop, status, rejectionReason: reason })
}
