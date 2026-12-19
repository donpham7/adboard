"use server"

import { redirect } from "next/navigation"

import { afterSignInPath } from "@/lib/auth/home"
import { LOGIN_PATH, safeRedirectPath } from "@/lib/auth/routes"
import { createClient } from "@/lib/supabase/server"

export type SignInError = "missing" | "credentials" | "rate_limited" | "unavailable"
export type SignInState = { error: SignInError | null; email: string }

export async function signIn(
  _prev: SignInState,
  formData: FormData
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")

  if (!email || !password) return { error: "missing", email }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    if (error.status === 429 || error.code === "over_request_rate_limit") {
      return { error: "rate_limited", email }
    }
    // Network failures and server errors: the problem is on our side.
    if (!error.status || error.status >= 500) return { error: "unavailable", email }
    // Don't reveal whether the account exists.
    return { error: "credentials", email }
  }

  redirect(await afterSignInPath(supabase, safeRedirectPath(formData.get("next"))))
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect(LOGIN_PATH)
}
