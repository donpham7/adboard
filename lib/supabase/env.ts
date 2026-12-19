/**
 * Public Supabase connection settings. Referenced as literal
 * `process.env.NEXT_PUBLIC_*` expressions so Next.js can inline them into the
 * browser bundle.
 */
export function getSupabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env.local and fill them in."
    )
  }

  return { url, anonKey }
}

/** Service-role key. SERVER ONLY: it bypasses Row-Level Security. */
export function getServiceRoleKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY. Add it to .env.local (local: `supabase status`) or to the Vercel project's environment variables."
    )
  }
  return key
}
