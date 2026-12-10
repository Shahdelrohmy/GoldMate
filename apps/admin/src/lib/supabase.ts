import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// The PUBLIC anon key only. The secret key must never be in the Admin web (AGENTS.md section 4, Security).
// null when the keys are not in .env yet: the login page then explains what is missing.
export const supabase = url && anonKey ? createClient(url, anonKey) : null
