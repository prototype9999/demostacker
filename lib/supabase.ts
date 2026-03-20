import { createClient, SupabaseClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// Returns null when env vars are not configured (build time, or missing deployment config)
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
