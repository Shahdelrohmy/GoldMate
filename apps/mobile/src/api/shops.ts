// Shop registration and review status (F-18): POST /shops, GET /shops/me, PATCH /shops/me.
// These endpoints are not merged yet (B2, W3), so shops stay on a mock until EXPO_PUBLIC_USE_MOCK_SHOPS=false.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Shop, ShopFormInput, ShopStatus } from '../types'
import { apiFetch, ApiError, USE_MOCK } from './client'
import type { ShopDto } from './contract'
import { uploadImage } from './upload'

export const MOCK_SHOPS = USE_MOCK || process.env.EXPO_PUBLIC_USE_MOCK_SHOPS !== 'false'
const MOCK_KEY = '@goldmate_mock_shop:'

const toShop = (dto: ShopDto): Shop => ({
  status: dto.status,
  name: dto.name,
  address: dto.address,
  phone: dto.phone,
  rejectionReason: dto.rejection_reason,
})

async function readMock(owner: string): Promise<Shop | null> {
  const raw = await AsyncStorage.getItem(MOCK_KEY + owner)
  return raw ? (JSON.parse(raw) as Shop) : null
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
 */
export async function saveMyShop(owner: string, input: ShopFormInput, existing: Shop | null): Promise<Shop> {
  if (MOCK_SHOPS) {
    return writeMock(owner, { status: 'pending', name: input.name, address: input.address, phone: input.phone, rejectionReason: null })
  }
  const licensePath = input.licenseDataUrl ? await uploadImage('licenses', input.licenseDataUrl) : undefined
  const body = { name: input.name, address: input.address, phone: input.phone, ...(licensePath ? { license_path: licensePath } : {}) }
  return toShop(await apiFetch<ShopDto>(existing ? '/shops/me' : '/shops', { method: existing ? 'PATCH' : 'POST', body }))
}

/** Mock only: stands in for the Admin, so every status can be tried on the phone. */
export async function simulateShopReview(owner: string, status: ShopStatus, reason: string | null): Promise<void> {
  const shop = await readMock(owner)
  if (MOCK_SHOPS && shop) await writeMock(owner, { ...shop, status, rejectionReason: reason })
}
