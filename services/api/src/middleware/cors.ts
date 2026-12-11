import type { RequestHandler } from 'express'

// The Admin web runs in a browser on another address than the API, so the browser asks the API first (CORS).
// Only the listed origins are allowed. The mobile app is not a browser and does not need this.
export function cors(allowedOrigins: string[]): RequestHandler {
  return (req, res, next) => {
    const origin = req.header('origin')
    res.vary('Origin')

    if (origin && allowedOrigins.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin)
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE')
      if (req.method === 'OPTIONS') {
        res.status(204).end()
        return
      }
    }

    next()
  }
}
