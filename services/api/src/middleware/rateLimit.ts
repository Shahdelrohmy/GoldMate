import type { RequestHandler } from 'express'
import { AppError } from './error.js'

// A small in-memory limit for the routes that need no sign-in (a visitor of a shop page can order). One counter per
// address and per window. It is per server process: with several servers the limit is per server.
export function rateLimit(max: number, windowMs: number, now: () => number = Date.now): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>()
  return (req, _res, next) => {
    const t = now()
    const key = req.ip ?? 'unknown'
    const entry = hits.get(key)
    if (!entry || entry.resetAt <= t) {
      hits.set(key, { count: 1, resetAt: t + windowMs })
      // Forget old addresses so the map cannot grow forever.
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k)
      next()
      return
    }
    entry.count += 1
    if (entry.count > max) {
      next(new AppError(429, 'rate_limited', 'Too many requests. Try again in a few minutes.'))
      return
    }
    next()
  }
}
