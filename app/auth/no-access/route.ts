import { NextResponse, type NextRequest } from "next/server"

import { LOGIN_PATH } from "@/lib/auth/routes"
import { createClient } from "@/lib/supabase/server"

/**
 * An account that signed in but has no profile (for example an invitation that
 * was cancelled after the link was opened). Sign it out and explain on the
 * sign-in page.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const url = request.nextUrl.clone()
  url.pathname = LOGIN_PATH
  url.search = "?error=no-access"
  return NextResponse.redirect(url)
}
