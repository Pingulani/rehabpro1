import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  // Grab the cookies attached to the incoming page request
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // Allows Supabase to read the current login session
        getAll() {
          return cookieStore.getAll()
        },
        // Allows Supabase to save refreshed session tokens
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // If called from a Server Component, Next.js blocks cookie writes.
            // That is fine because our middleware handles refreshing the session instead.
          }
        },
      },
    }
  )
}