"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { cn } from "cn"

/**
 * A sidebar item (design: 28px, sidebar-accent for hover and current, current
 * also weight 500 with a foreground icon). `match` decides when it's current.
 */
export function NavLink({
  href,
  icon,
  label,
  count,
  match = "exact",
}: {
  href: string
  /** A rendered icon, e.g. <InboxIcon />. */
  icon: React.ReactNode
  label: string
  count?: number
  match?: "exact" | "prefix"
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [path, query] = href.split("?")
  let current = match === "prefix" ? pathname.startsWith(path) : pathname === path
  if (current && query) {
    const want = new URLSearchParams(query)
    for (const [k, v] of want) {
      // `/queue` with no view is "My queue".
      const have = searchParams.get(k) ?? (k === "view" ? "self" : null)
      if (have !== v) current = false
    }
  }

  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "group flex h-7 w-full items-center gap-2 rounded-md px-2 text-[13px] leading-[18px] text-sidebar-foreground hover:bg-sidebar-accent",
        current && "bg-sidebar-accent font-medium"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex flex-none [&>svg]:size-4",
          current ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count != null ? (
        <span className="text-[11px] text-muted-foreground tabular-nums">{count}</span>
      ) : null}
    </Link>
  )
}

export function NavSection({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 pt-3 pb-1 text-[11px] leading-4 font-medium tracking-[0.04em] text-muted-foreground uppercase">
      {children}
    </div>
  )
}
