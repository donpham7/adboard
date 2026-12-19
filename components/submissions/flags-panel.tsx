"use client"

import { CircleCheckIcon, SearchCheckIcon, SparklesIcon, UserIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "cn"

import type { FlagView } from "@/lib/checks/flag-view"

import { SeverityBadge } from "./severity-badge"

const MARKER: Record<FlagView["severity"], string> = {
  high: "bg-danger-solid",
  medium: "bg-warning-solid",
  low: "bg-info-solid",
}

/**
 * The flags panel on the right of a submission (design: FlagCard). One card per flag in
 * reading order; the selected card opens to show why it matters and better wording.
 */
export function FlagsPanel({
  flags,
  selectedId,
  onSelect,
  title = "Flags",
  status,
  empty,
}: {
  flags: FlagView[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  title?: string
  /** Under the heading, e.g. "Checked 2 minutes ago". */
  status?: ReactNode
  /** Shown when there are no flags. */
  empty: ReactNode
}) {
  const counts = (["high", "medium", "low"] as const)
    .map((s) => [s, flags.filter((f) => f.severity === s).length] as const)
    .filter(([, n]) => n > 0)

  return (
    <aside
      aria-label={title}
      className="flex w-[360px] shrink-0 flex-col border-l bg-background xl:w-[var(--flags-panel-width)]"
    >
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2">
        <h2 className="text-[15px] leading-[22px] font-semibold">
          {title}
          {flags.length > 0 ? <span className="ml-1.5 text-muted-foreground tabular-nums">{flags.length}</span> : null}
        </h2>
        <div className="flex items-center gap-3 text-xs">
          {counts.map(([severity, n]) => (
            <span key={severity} className="flex items-center gap-1">
              <SeverityBadge severity={severity} plain />
              <span className="text-muted-foreground tabular-nums">{n}</span>
            </span>
          ))}
        </div>
        {status ? <div className="w-full text-xs text-muted-foreground">{status}</div> : null}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {flags.length === 0 ? (
          <div className="px-2 py-8 text-center text-muted-foreground">{empty}</div>
        ) : (
          <ol className="flex flex-col gap-2">
            {flags.map((flag) => (
              <li key={flag.id}>
                <FlagCard
                  flag={flag}
                  selected={flag.id === selectedId}
                  onSelect={() => onSelect(flag.id === selectedId ? null : flag.id)}
                />
              </li>
            ))}
          </ol>
        )}
      </div>
    </aside>
  )
}

function FlagCard({ flag, selected, onSelect }: { flag: FlagView; selected: boolean; onSelect: () => void }) {
  return (
    <article
      className={cn(
        "rounded-lg border bg-card transition-shadow",
        selected && "border-foreground/30 shadow-sm",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-expanded={selected}
        className="flex w-full flex-col gap-1.5 rounded-lg p-4 text-left"
      >
        <span className="flex items-start gap-2">
          <span
            className={cn(
              "mt-0.5 grid h-4 min-w-4 shrink-0 place-items-center rounded-full px-1 text-[10px] leading-none font-semibold text-white tabular-nums",
              selected ? "bg-primary" : MARKER[flag.severity],
            )}
            aria-label={`Flag ${flag.number}`}
          >
            {flag.number}
          </span>
          <span className="text-[14px] leading-5 font-semibold">{flag.title}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs text-muted-foreground">
          <SeverityBadge severity={flag.severity} plain />
          <span aria-hidden>·</span>
          <span>{flag.regulation}</span>
          {flag.source !== "rule" ? (
            <>
              <span aria-hidden>·</span>
              <span className="flex items-center gap-1">
                {flag.source === "ai" ? <SparklesIcon className="size-3" aria-hidden /> : <UserIcon className="size-3" aria-hidden />}
                {flag.source === "ai" ? "AI" : "Reviewer"}
              </span>
            </>
          ) : null}
        </span>
        {flag.quote ? (
          <span className="ml-6 line-clamp-2 border-l-2 pl-2 text-[13px] leading-[18px] text-muted-foreground italic">
            “{flag.quote}”
          </span>
        ) : (
          <span className="ml-6 text-xs text-muted-foreground">Missing from the copy</span>
        )}
        <span className={cn("pl-6 text-[14px] leading-5", !selected && "line-clamp-2")}>{flag.explanation}</span>
      </button>

      {selected ? (
        <div className="flex flex-col gap-3 border-t px-4 py-3 pl-10">
          {flag.suggestedFix ? (
            <div>
              <p className="text-xs font-medium text-muted-foreground">Better wording</p>
              <p className="mt-0.5 text-[14px] leading-5">{flag.suggestedFix}</p>
            </div>
          ) : null}
          {flag.citation ? (
            <p className="text-xs text-muted-foreground">
              {flag.regulation} · {flag.citation}
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

/** Empty states for the panel. */
export function NoFlags({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <CircleCheckIcon className="size-5 text-success-fg" aria-hidden />
      <p>{children}</p>
    </div>
  )
}

export function NotChecked({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <SearchCheckIcon className="size-5" aria-hidden />
      <p>{children}</p>
    </div>
  )
}
