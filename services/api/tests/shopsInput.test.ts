import { ZodError } from 'zod'
import { describe, expect, it } from 'vitest'
import { isOwnLicensePath, parseShopInput, parseShopUpdate } from '../src/services/shopsInput.js'

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

const valid = { name: 'Gold House', address: '5 Main St, Cairo', phone: '01012345678', license_path: `${ME}/license.jpg` }

describe('isOwnLicensePath', () => {
  it('accepts one file in my own folder', () => {
    expect(isOwnLicensePath(`${ME}/license.jpg`, ME)).toBe(true)
  })

  it.each([
    ['another user folder', `${OTHER}/license.jpg`],
    ['no folder', 'license.jpg'],
    ['no file name', `${ME}/`],
    ['a sub folder', `${ME}/a/license.jpg`],
    ['going up', `${ME}/../${OTHER}/license.jpg`],
    ['a backslash', `${ME}\\license.jpg`],
    ['a prefix that only looks the same', `${ME}x/license.jpg`],
  ])('rejects %s', (_name, path) => {
    expect(isOwnLicensePath(path, ME)).toBe(false)
  })
})

describe('parseShopInput', () => {
  it('accepts the required fields and defaults the coordinates to null', () => {
    expect(parseShopInput(valid, ME)).toEqual({ ...valid, latitude: null, longitude: null })
  })

  it('trims the text fields', () => {
    expect(parseShopInput({ ...valid, name: '  Gold House  ', phone: ' 010 ' }, ME)).toMatchObject({ name: 'Gold House', phone: '010' })
  })

  it('accepts both coordinates', () => {
    expect(parseShopInput({ ...valid, latitude: 30.04, longitude: 31.23 }, ME)).toMatchObject({ latitude: 30.04, longitude: 31.23 })
  })

  it('drops unknown fields: the app can never set status, owner_id or premium', () => {
    const result = parseShopInput({ ...valid, status: 'approved', owner_id: OTHER, premium: { type: 'percent', value: 1 } }, ME)
    expect(result).not.toHaveProperty('status')
    expect(result).not.toHaveProperty('owner_id')
    expect(result).not.toHaveProperty('premium')
  })

  it.each(['name', 'address', 'phone', 'license_path'])('rejects a missing %s', (field) => {
    const { [field]: _removed, ...rest } = valid as Record<string, string>
    expect(() => parseShopInput(rest, ME)).toThrow(ZodError)
  })

  it('rejects empty text after trimming', () => {
    expect(() => parseShopInput({ ...valid, name: '   ' }, ME)).toThrow(ZodError)
  })

  it('rejects text that is too long', () => {
    expect(() => parseShopInput({ ...valid, name: 'a'.repeat(121) }, ME)).toThrow(ZodError)
    expect(() => parseShopInput({ ...valid, address: 'a'.repeat(301) }, ME)).toThrow(ZodError)
    expect(() => parseShopInput({ ...valid, phone: '1'.repeat(21) }, ME)).toThrow(ZodError)
  })

  it('rejects only one coordinate', () => {
    expect(() => parseShopInput({ ...valid, latitude: 30 }, ME)).toThrow(ZodError)
    expect(() => parseShopInput({ ...valid, longitude: 31 }, ME)).toThrow(ZodError)
    expect(() => parseShopInput({ ...valid, latitude: 30, longitude: null }, ME)).toThrow(ZodError)
  })

  it('rejects coordinates out of range', () => {
    expect(() => parseShopInput({ ...valid, latitude: 91, longitude: 31 }, ME)).toThrow(ZodError)
    expect(() => parseShopInput({ ...valid, latitude: 30, longitude: 181 }, ME)).toThrow(ZodError)
  })

  it("rejects a license_path outside the user's own folder", () => {
    expect(() => parseShopInput({ ...valid, license_path: `${OTHER}/license.jpg` }, ME)).toThrow(ZodError)
    expect(() => parseShopInput({ ...valid, license_path: `${ME}/../${OTHER}/x.jpg` }, ME)).toThrow(ZodError)
  })
})

describe('parseShopUpdate', () => {
  it('accepts one field', () => {
    expect(parseShopUpdate({ name: ' New name ' }, ME)).toEqual({ name: 'New name' })
  })

  it('does not add defaults: only what was sent', () => {
    expect(parseShopUpdate({ phone: '0100' }, ME)).toEqual({ phone: '0100' })
  })

  it('rejects an empty body', () => {
    expect(() => parseShopUpdate({}, ME)).toThrow(ZodError)
  })

  it('a body with only unknown fields counts as empty', () => {
    expect(() => parseShopUpdate({ status: 'approved' }, ME)).toThrow(ZodError)
  })

  it('drops unknown fields next to a valid one', () => {
    expect(parseShopUpdate({ name: 'X', status: 'approved', owner_id: OTHER }, ME)).toEqual({ name: 'X' })
  })

  it('accepts a new license_path in my own folder', () => {
    expect(parseShopUpdate({ license_path: `${ME}/new.png` }, ME)).toEqual({ license_path: `${ME}/new.png` })
  })

  it("rejects a license_path outside the user's own folder", () => {
    expect(() => parseShopUpdate({ license_path: `${OTHER}/x.jpg` }, ME)).toThrow(ZodError)
  })

  it('needs both coordinates together, and accepts both null', () => {
    expect(parseShopUpdate({ latitude: 30, longitude: 31 }, ME)).toEqual({ latitude: 30, longitude: 31 })
    expect(parseShopUpdate({ latitude: null, longitude: null }, ME)).toEqual({ latitude: null, longitude: null })
    expect(() => parseShopUpdate({ latitude: 30 }, ME)).toThrow(ZodError)
    expect(() => parseShopUpdate({ latitude: 30, longitude: null }, ME)).toThrow(ZodError)
  })

  it('rejects empty text after trimming', () => {
    expect(() => parseShopUpdate({ address: '  ' }, ME)).toThrow(ZodError)
  })
})