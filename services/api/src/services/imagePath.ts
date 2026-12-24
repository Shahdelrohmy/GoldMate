import { AppError } from '../middleware/error.js'

// A photo path that a shop sends: <owner user id>/<file name>.<jpg|jpeg|png|webp>. The storage policy already stops a shop from
// writing in someone else's folder; this check stops it from pointing a product at someone else's photo.
const FILE = /^[A-Za-z0-9._-]{1,100}\.(?:jpe?g|png|webp)$/i

/** undefined = field not sent (keep as is), null = no photo, string = the valid path. */
export function shopImagePath(ownerId: string, path: string | null | undefined): string | null | undefined {
  if (path === undefined || path === null) return path
  const [folder, file, ...rest] = path.split('/')
  if (folder !== ownerId || file === undefined || rest.length > 0 || !FILE.test(file)) {
    throw new AppError(400, 'validation_failed', 'image_path must be a photo uploaded to your own folder')
  }
  return path
}
