import { supabase } from '../lib/supabase'

/** Buckets (shop-images is public: customers see the photos): each user may only write inside their own folder (storage policies). */
export type ImageBucket = 'invoices' | 'licenses' | 'shop-images'

/**
 * Uploads one photo as <user id>/<random name> and returns that path.
 * `dataUrl` is "data:<mime>;base64,<bytes>" (the picker gives the photo as base64: reading a file:// uri through
 * fetch() returned a broken 14-byte file, and storage-js cannot read React Native's FormData).
 * Never logs the image or its path.
 */
export async function uploadImage(bucket: ImageBucket, dataUrl: string): Promise<string> {
  if (!supabase) throw new Error('Sign in is needed to upload a photo')
  const { data } = await supabase.auth.getUser()
  if (!data.user) throw new Error('Sign in is needed to upload a photo')
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl)
  if (!match) throw new Error('The photo must be a JPG, PNG or WebP image')
  const [, mime, base64] = match
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  if (bytes.length < 100) throw new Error('The photo could not be read')
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const path = `${data.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, bytes.buffer, { contentType: mime })
  if (error) throw error
  return path
}
