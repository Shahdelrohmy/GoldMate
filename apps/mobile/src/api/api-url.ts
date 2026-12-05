// Where is the API? A phone cannot use "localhost": that is the phone itself.
// When EXPO_PUBLIC_API_URL is empty or points to localhost, use the computer that serves the app (Expo's hostUri,
// for example "192.168.1.5:8081") with the API port. Any other EXPO_PUBLIC_API_URL is used as written.
const API_PORT = 3000

export function resolveApiUrl(configured: string | undefined, expoHostUri: string | undefined): string {
  const url = (configured ?? '').trim().replace(/\/+$/, '')
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)
  if (url && !isLocalhost) return url

  const host = expoHostUri?.split(':')[0]
  // A tunnel host (expo start --tunnel) forwards only the app, not the API.
  if (host && /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return `http://${host}:${API_PORT}`
  return url || `http://localhost:${API_PORT}`
}
