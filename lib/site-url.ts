import "server-only"

import { headers } from "next/headers"

/**
 * The address people open Adboard at, for links we hand out (invite links).
 * NEXT_PUBLIC_SITE_URL wins when set; otherwise the request's own host, which
 * on Vercel is the production or preview domain being used.
 */
export async function getSiteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL
  if (configured) return configured.replace(/\/+$/, "")
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto =
    h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}
