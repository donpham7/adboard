"use server"

import { createClient } from "@/lib/supabase/server"

import { isInAppPath } from "./messages"

export type Toast = { id: string; title: string; body: string; url: string }

/**
 * The caller's notifications not shown yet, oldest first (up to 5), marked as shown in the
 * same call. Runs with the person's own client, so they only ever see and mark their own
 * rows. Only rows this call actually marked are returned, so two overlapping polls (or two
 * tabs) never show the same toast twice.
 */
export async function takeNotifications(): Promise<Toast[]> {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims.sub
  if (!userId) return []

  const { data: unread, error } = await supabase
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .is("read_at", null)
    .order("created_at", { ascending: true })
    .limit(5)
  if (error) {
    console.error("notifications read failed", error.message)
    return []
  }
  if (!unread?.length) return []

  const { data: taken, error: markError } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .in(
      "id",
      unread.map((n) => n.id),
    )
    .is("read_at", null)
    .select("id, title, body, url, created_at")
  if (markError) {
    console.error("notifications mark-read failed", markError.message)
    return []
  }

  return (taken ?? [])
    .filter((n) => isInAppPath(n.url))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(({ id, title, body, url }) => ({ id, title, body, url }))
}
