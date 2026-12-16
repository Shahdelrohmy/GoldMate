import { z } from 'zod'

// Request bodies of POST /shops and PATCH /shops/me. Rules: ShopInput and ShopUpdate in contracts/openapi.yaml.
// Unknown fields (for example `status`, `owner_id` or `premium`) are dropped, so the app can never set them.

/** `<user id>/<file name>` in the private bucket "licenses": the user's own folder, one file, no tricks. */
export function isOwnLicensePath(path: string, userId: string): boolean {
  const prefix = `${userId}/`
  if (!path.startsWith(prefix)) return false
  const fileName = path.slice(prefix.length)
  return fileName.length > 0 && !fileName.includes('/') && !fileName.includes('\\') && !fileName.includes('..')
}

const fields = {
  name: z.string('name is required').trim().min(1, 'name is required').max(120, 'name is too long'),
  address: z.string('address is required').trim().min(1, 'address is required').max(300, 'address is too long'),
  phone: z.string('phone is required').trim().min(1, 'phone is required').max(20, 'phone is too long'),
  license_path: z.string('license_path is required').min(1, 'license_path is required'),
  latitude: z.number('latitude must be a number').min(-90, 'latitude is not valid').max(90, 'latitude is not valid').nullable(),
  longitude: z
    .number('longitude must be a number')
    .min(-180, 'longitude is not valid')
    .max(180, 'longitude is not valid')
    .nullable(),
}

const BOTH_OR_NONE = 'Send both latitude and longitude, or neither'

type Coordinates = { latitude?: number | null | undefined; longitude?: number | null | undefined }

function bothOrNone(v: Coordinates): boolean {
  return (v.latitude === undefined) === (v.longitude === undefined) && (v.latitude === null) === (v.longitude === null)
}

const createSchema = z
  .object({ ...fields, latitude: fields.latitude.default(null), longitude: fields.longitude.default(null) })
  .refine(bothOrNone, BOTH_OR_NONE)

const updateSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change')
  .refine(bothOrNone, BOTH_OR_NONE)

export type ShopInput = z.infer<typeof createSchema>
export type ShopUpdateInput = z.infer<typeof updateSchema>

const LICENSE_ERROR = 'license_path must be a file inside your own folder'

/** Body of POST /shops. `userId` comes from the token. Throws ZodError (400 validation_failed). */
export function parseShopInput(body: unknown, userId: string): ShopInput {
  return createSchema
    .refine((v) => isOwnLicensePath(v.license_path, userId), { message: LICENSE_ERROR, path: ['license_path'] })
    .parse(body)
}

/** Body of PATCH /shops/me. Same rules, but every field is optional (at least one is required). */
export function parseShopUpdate(body: unknown, userId: string): ShopUpdateInput {
  return updateSchema
    .refine((v) => v.license_path === undefined || isOwnLicensePath(v.license_path, userId), {
      message: LICENSE_ERROR,
      path: ['license_path'],
    })
    .parse(body)
}