"use server"

import { redirect } from "next/navigation"

import { afterSignInPath } from "@/lib/auth/home"
import { parseAccept, type AcceptFieldErrors } from "@/lib/invites/validate"
import { createClient } from "@/lib/supabase/server"

import { loadInvitation, needsSetup } from "./load"

export type AcceptState = {
  fieldErrors?: AcceptFieldErrors
  error?: "expired" | "invalid" | "failed"
  name?: string
}

/**
 * Accepts an invitation: uses the one-time token (which confirms the account;
 * the database then creates the profile and workspace membership), then sets
 * the person's name and password and signs them in.
 */
export async function acceptInvite(
  _prev: AcceptState,
  formData: FormData
): Promise<AcceptState> {
  const parsed = parseAccept({
    name: formData.get("name"),
    password: formData.get("password"),
  })
  const typedName = String(formData.get("name") ?? "")
  if (!parsed.ok) return { fieldErrors: parsed.errors, name: typedName }

  const invitation = await loadInvitation(formData.get("invitation"))
  const token = formData.get("token")
  if (!invitation || typeof token !== "string" || !token) return { error: "invalid" }

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const signedInEmail = (claims?.claims.email as string | undefined)?.toLowerCase()
  // A previous attempt may have used the token but not finished (no name or
  // password yet); the same signed-in person can finish without the token.
  const resuming =
    invitation.status === "accepted" &&
    signedInEmail === invitation.email &&
    (await needsSetup(supabase, claims!.claims.sub))

  if (!resuming) {
    if (invitation.status !== "pending") return { error: "invalid" }
    const { data, error } = await supabase.auth.verifyOtp({
      type: "invite",
      token_hash: token,
    })
    if (error || !data.user) return { error: "expired", name: typedName }
    if (data.user.email?.toLowerCase() !== invitation.email) {
      await supabase.auth.signOut()
      return { error: "invalid" }
    }
  }

  const { data: updated, error: updateError } = await supabase.auth.updateUser({
    password: parsed.password,
    data: { full_name: parsed.name },
  })
  if (updateError || !updated.user) return { error: "failed", name: typedName }

  const { data: profile } = await supabase
    .from("profiles")
    .update({ full_name: parsed.name })
    .eq("id", updated.user.id)
    .select("id")
    .maybeSingle()
  if (!profile) {
    // Confirmed, but the database made no profile (the invitation was cancelled
    // at the same moment). Don't leave a session that can't do anything.
    await supabase.auth.signOut()
    return { error: "invalid" }
  }

  redirect(await afterSignInPath(supabase, "/"))
}

