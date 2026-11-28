import { supabase } from '../lib/supabase'

export const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK !== 'false'
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000'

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
  const response = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  if (response.status === 204) return undefined as T
  const json = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, json?.error?.code ?? 'unknown', json?.error?.message ?? 'Request failed')
  }
  return json as T
}
