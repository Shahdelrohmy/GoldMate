import { uploadImage } from '../../api/upload'

/**
 * Turns the value of usePhotoField into what the API wants as image_path:
 * undefined = keep (leave the field out), null = remove, data URL = upload to the public bucket and send the path.
 */
export async function shopPhotoPath(photo: string | null | undefined): Promise<string | null | undefined> {
  if (photo === undefined || photo === null) return photo
  return uploadImage('shop-images', photo)
}
