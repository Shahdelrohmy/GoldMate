import cron from 'node-cron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadEnv } from '../src/config/env.js'
import { PRICE_JOB_SCHEDULE, refreshPrices, startPriceJob } from '../src/services/priceJob.js'

const PRICES = { ounceUsd: 3650, usdEgp: 54.693 }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('refreshPrices', () => {
  it('saves the fetched prices and answers true', async () => {
    const save = vi.fn(async () => {})

    expect(await refreshPrices({ fetchPrices: async () => PRICES, save })).toBe(true)
    expect(save).toHaveBeenCalledWith(PRICES)
  })

  it('a failing price source is only logged: nothing is saved, nothing is thrown', async () => {
    const save = vi.fn(async () => {})
    const fetchPrices = async () => {
      throw new Error('Gold price request failed: HTTP 500')
    }

    expect(await refreshPrices({ fetchPrices, save })).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('Hourly price update failed: Gold price request failed: HTTP 500')
  })

  it('a failing save is only logged too', async () => {
    const save = async () => {
      throw new Error('Failed to save gold price: Database unavailable')
    }

    expect(await refreshPrices({ fetchPrices: async () => PRICES, save })).toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe('startPriceJob', () => {
  it('runs at minute 0 of every hour', () => {
    expect(PRICE_JOB_SCHEDULE).toBe('0 * * * *')
    expect(cron.validate(PRICE_JOB_SCHEDULE)).toBe(true)
  })

  it('does not call the price source when it starts', async () => {
    const fetchPrices = vi.fn(async () => PRICES)
    const task = startPriceJob({ fetchPrices, save: async () => {} })

    await task.stop()

    expect(fetchPrices).not.toHaveBeenCalled()
  })
})

describe('PRICE_JOB_ENABLED', () => {
  const base = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'x' }

  it('is off by default', () => {
    expect(loadEnv(base).priceJobEnabled).toBe(false)
  })

  it('is on only for "true"', () => {
    expect(loadEnv({ ...base, PRICE_JOB_ENABLED: 'true' }).priceJobEnabled).toBe(true)
    expect(loadEnv({ ...base, PRICE_JOB_ENABLED: 'false' }).priceJobEnabled).toBe(false)
  })

  it('rejects any other value instead of guessing', () => {
    expect(() => loadEnv({ ...base, PRICE_JOB_ENABLED: 'yes' })).toThrow(/PRICE_JOB_ENABLED/)
  })
})
describe('ZAKAT_REMINDER_JOB_ENABLED', () => {
  const base = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'x' }

  it('is off by default', () => {
    expect(loadEnv(base).zakatReminderJobEnabled).toBe(false)
  })

  it('is on only for "true"', () => {
    expect(loadEnv({ ...base, ZAKAT_REMINDER_JOB_ENABLED: 'true' }).zakatReminderJobEnabled).toBe(true)
    expect(loadEnv({ ...base, ZAKAT_REMINDER_JOB_ENABLED: 'false' }).zakatReminderJobEnabled).toBe(false)
  })

  it('rejects any other value instead of guessing', () => {
    expect(() => loadEnv({ ...base, ZAKAT_REMINDER_JOB_ENABLED: 'yes' })).toThrow(/ZAKAT_REMINDER_JOB_ENABLED/)
  })

  it('does not turn on the price job, and the other way round', () => {
    const env = loadEnv({ ...base, ZAKAT_REMINDER_JOB_ENABLED: 'true' })
    expect(env.priceJobEnabled).toBe(false)
    expect(loadEnv({ ...base, PRICE_JOB_ENABLED: 'true' }).zakatReminderJobEnabled).toBe(false)
  })
})
