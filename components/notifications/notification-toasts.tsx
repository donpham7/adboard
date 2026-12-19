"use client"

import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useRef } from "react"
import { toast } from "sonner"

import { takeNotifications } from "@/lib/notifications/actions"

const POLL_MS = 30_000
const TOAST_MS = 8_000

// Ids already shown in this tab. Module level, so a remount (React's dev double mount, or the
// layout re-rendering) can't show the same notification twice.
const shown = new Set<string>()

/**
 * Shows new notifications as toasts (ARCHITECTURE.md §10–§11): on load, on every page change,
 * and every 30 seconds while the tab is visible. Renders nothing itself.
 */
export function NotificationToasts() {
  const pathname = usePathname()
  const router = useRouter()
  const busy = useRef(false)

  const check = useCallback(async () => {
    if (busy.current || document.visibilityState !== "visible") return
    busy.current = true
    try {
      const items = await takeNotifications()
      for (const item of items) {
        if (shown.has(item.id)) continue
        shown.add(item.id)
        toast(item.title, {
          id: `notification-${item.id}`,
          description: item.body,
          duration: TOAST_MS,
          action: item.url.startsWith("/")
            ? { label: "Open", onClick: () => router.push(item.url) }
            : undefined,
        })
      }
    } catch {
      // Offline or signed out: try again on the next page change or tick.
    } finally {
      busy.current = false
    }
  }, [router])

  // On load and on every page change.
  useEffect(() => {
    void check()
  }, [pathname, check])

  // Every 30 seconds while the tab is visible, and as soon as it becomes visible again.
  useEffect(() => {
    const timer = setInterval(() => void check(), POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === "visible") void check()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [check])

  return null
}
