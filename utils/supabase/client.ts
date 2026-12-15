import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  // Creates a single reusable connection for the user's browser
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}