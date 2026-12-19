import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import { resolveHomePath } from "@/lib/auth/home"
import { LOGIN_PATH, NO_ACCESS_PATH, isPublicPath } from "@/lib/auth/routes"

import type { Database } from "./database.types"
import { getSupabasePublicEnv } from "./env"

/**
 * Refreshes the Supabase session cookie on every request and sends visitors
 * without a session to the login page (remembering where they were going).
 */
export async function updateSession(request: NextRequest) {
  const { url, anonKey } = getSupabasePublicEnv()
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        )
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        )
        Object.entries(headers).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value)
        )
      },
    },
  })

  // Do not run code between createServerClient and getClaims(): it validates
  // the JWT and refreshes an expired session, which sets the new cookies.
  const { data } = await supabase.auth.getClaims()
  const isSignedIn = Boolean(data?.claims)

  const { pathname, search } = request.nextUrl
  if (!isSignedIn && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = LOGIN_PATH
    loginUrl.search = ""
    if (pathname !== "/") loginUrl.searchParams.set("next", pathname + search)

    const redirect = NextResponse.redirect(loginUrl)
    // Keep any refreshed/cleared auth cookies on the redirect response.
    supabaseResponse.cookies
      .getAll()
      .forEach((cookie) => redirect.cookies.set(cookie))
    return redirect
  }

  // Signed in: `/` and `/login` go to the person's home page for their role.
  if (isSignedIn && (pathname === "/" || pathname === LOGIN_PATH)) {
    const home =
      (await resolveHomePath(supabase, data!.claims.sub)) ?? NO_ACCESS_PATH
    const homeUrl = request.nextUrl.clone()
    homeUrl.pathname = home
    homeUrl.search = ""
    const redirect = NextResponse.redirect(homeUrl)
    supabaseResponse.cookies
      .getAll()
      .forEach((cookie) => redirect.cookies.set(cookie))
    return redirect
  }

  // Return supabaseResponse as-is (or copy its cookies onto any new response)
  // so the browser and server stay in sync on the session.
  return supabaseResponse
}
