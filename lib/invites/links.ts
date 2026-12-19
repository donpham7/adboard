import "server-only"

import { INVITE_PATH } from "@/lib/auth/routes"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSiteUrl } from "@/lib/site-url"

/**
 * Makes a fresh invite link for a pending invitation. Supabase creates the
 * (unconfirmed) account on the first call; each new link replaces the last one.
 * The link carries the invitation id (to show who it's for) and a one-time
 * token that's only used when the person submits the accept form, so link
 * previews in chat apps can't use it up. Call only after checking the caller
 * may see this invitation.
 */
export async function createInviteLink(invitation: {
  id: string
  email: string
}): Promise<string> {
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email: invitation.email,
  })
  if (error || !data.properties?.hashed_token) {
    throw new InviteLinkError(error?.message ?? "No token returned")
  }
  const url = new URL(INVITE_PATH, await getSiteUrl())
  url.searchParams.set("invitation", invitation.id)
  url.searchParams.set("token", data.properties.hashed_token)
  return url.toString()
}

/**
 * Removes the account Supabase made for an invitation that was cancelled, so
 * an old link stops working and the email can be invited again later. Only
 * touches accounts that never accepted (unconfirmed).
 */
export async function deleteUnacceptedAccount(email: string) {
  const admin = createAdminClient()
  // generateLink returns the existing unconfirmed account for this email; it
  // fails for a confirmed one, which we must never delete.
  const { data, error } = await admin.auth.admin.generateLink({ type: "invite", email })
  if (error || !data.user || data.user.email_confirmed_at) return
  await admin.auth.admin.deleteUser(data.user.id)
}

export class InviteLinkError extends Error {}
