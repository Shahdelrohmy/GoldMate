import Constants from 'expo-constants'
import { supabase } from '../lib/supabase'
import { resolveApiUrl } from './api-url'

export const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK !== 'false'
export const API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri)
const TIMEOUT_MS = 10_000
if (__DEV__) console.log(`GoldMate API: ${USE_MOCK ? 'mock data' : API_URL}`)

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

// Calls the Node API with the Supabase token. Errors come back as { error: { code, message } } (AGENTS.md section 4).
export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null
  // Without a time limit an unreachable server leaves the screen loading for minutes.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    })
  } catch {
    if (__DEV__) console.warn(`GoldMate API unreachable: ${API_URL}${path}`)
    throw new ApiError(0, 'unreachable', 'Cannot reach the server')
  } finally {
    clearTimeout(timer)
  }
  if (response.status === 204) return undefined as T
  const json = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, json?.error?.code ?? 'unknown', json?.error?.message ?? 'Request failed')
  }
  return json as T
}
