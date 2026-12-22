import { z } from 'zod'

// Reads and validates environment variables once, at startup.
// Supabase renamed its keys: "secret key" (new) = "service_role key" (legacy). Either works here.

// .env.example ships these two names with an empty value, so "" means "not set" (the default URL is used).
const optionalUrl = z.preprocess((value) => (value === '' ? undefined : value), z.url().optional())

const schema = z
  .object({
    PORT: z.coerce.number().int().positive().default(3000),
    SUPABASE_URL: z.url(),
    SUPABASE_SECRET_KEY: z.string().min(1).optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    // The hourly price job (F-07). OFF by default: only ONE running API should turn it on,
    // otherwise every developer's machine would add its own price row every hour.
    PRICE_JOB_ENABLED: z.enum(['true', 'false']).default('false'),
    // The daily zakat reminder job (F-14). OFF by default, for the same reason as the price job:
    // only ONE running API should turn it on.
    ZAKAT_REMINDER_JOB_ENABLED: z.enum(['true', 'false']).default('false'),
    // Price sources (F-07). Optional: the defaults are in services/priceFetcher.ts.
    GOLD_PRICE_API_URL: optionalUrl,
    FX_API_URL: optionalUrl,
    // Comma-separated browser origins of the Admin web (CORS). Default: the Vite dev server.
    ADMIN_WEB_ORIGINS: z.string().default('http://localhost:5173,http://localhost:8081'),
  })
  .refine((v) => v.SUPABASE_SECRET_KEY !== undefined || v.SUPABASE_SERVICE_ROLE_KEY !== undefined, {
    message: 'Set SUPABASE_SECRET_KEY (or the legacy SUPABASE_SERVICE_ROLE_KEY)',
    path: ['SUPABASE_SECRET_KEY'],
  })

export type Env = {
  port: number
  supabaseUrl: string
  /** Backend-only key. It bypasses Row Level Security: never send it to the mobile app or the Admin web. */
  supabaseSecretKey: string
  /** True only when PRICE_JOB_ENABLED=true. */
  priceJobEnabled: boolean
  /** True only when ZAKAT_REMINDER_JOB_ENABLED=true. */
  zakatReminderJobEnabled: boolean
  /** undefined = use the default gold price URL. */
  goldPriceApiUrl: string | undefined
  /** undefined = use the default USD/EGP URL. */
  fxApiUrl: string | undefined
  /** Browser origins that may call the API. */
  adminWebOrigins: string[]
}

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.') || 'env'}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment: ${problems}`)
  }
  const v = parsed.data
  const key = v.SUPABASE_SECRET_KEY ?? v.SUPABASE_SERVICE_ROLE_KEY
  if (key === undefined) throw new Error('Invalid environment: missing Supabase secret key')
  return {
    port: v.PORT,
    supabaseUrl: v.SUPABASE_URL,
    supabaseSecretKey: key,
    priceJobEnabled: v.PRICE_JOB_ENABLED === 'true',
    zakatReminderJobEnabled: v.ZAKAT_REMINDER_JOB_ENABLED === 'true',
    goldPriceApiUrl: v.GOLD_PRICE_API_URL,
    fxApiUrl: v.FX_API_URL,
    adminWebOrigins: v.ADMIN_WEB_ORIGINS.split(',').map((o) => o.trim()).filter((o) => o !== ''),
  }
}