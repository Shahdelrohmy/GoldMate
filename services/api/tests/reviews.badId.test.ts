import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { ReviewsRepo } from '../src/db/reviews.js'
import { fakeShopsRepo } from './helpers/fakeShopsRepo.js'

// F-23: a malformed shop id. Postgres refuses it with an error, so the query must never run.

const reviews = {
  findApprovedShop: async () => {
    throw new Error('invalid input syntax for type uuid')
  },
} as unknown as ReviewsRepo

const app = createApp({
  verifyToken: async () => ({ id: '00000000-0000-4000-8000-00000000000b', role: 'individual' }),
  shopsRepo: fakeShopsRepo().repo,
  reviewsRepo: reviews,
})

describe('review routes with a malformed shop id', () => {
  it.each([
    ['get', '/marketplace/shops/abc/reviews'],
    ['get', '/marketplace/shops/abc/reviews/me'],
    ['put', '/marketplace/shops/abc/reviews/me'],
  ] as const)('%s %s gives 404', async (method, path) => {
    const res = await request(app)[method](path).set('Authorization', 'Bearer t').send({ rating: 5, comment: null })
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('not_found')
  })
})
