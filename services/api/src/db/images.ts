import type { SupabaseClient } from '@supabase/supabase-js'

// Shop photos (products and offers) live in the PUBLIC bucket "shop-images": the path is stored, the public URL is built on read.
export const SHOP_IMAGES_BUCKET = 'shop-images'

/** Public URL of a stored photo, or null when there is none. No network call: the URL is built from the project address. */
export function imageUrl(client: SupabaseClient, path: string | null | undefined): string | null {
  if (!path) return null
  return client.storage.from(SHOP_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
}
