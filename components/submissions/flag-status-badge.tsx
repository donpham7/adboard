import { CheckIcon, CircleDotIcon, CircleIcon, CircleSlashIcon, HistoryIcon, type LucideIcon } from "lucide-react"
import { cn } from "cn"

import type { FlagStatus } from "@/lib/review/decision-state"

const LOOK: Record<FlagStatus, { label: string; icon: LucideIcon; className: string }> = {
  open: { label: "To review", icon: CircleIcon, className: "border-input bg-card text-foreground" },
  confirmed: { label: "Confirmed", icon: CircleDotIcon, className: "border-danger-border bg-danger-bg text-danger-fg" },
  resolved: { label: "Fixed", icon: CheckIcon, className: "border-success-border bg-success-bg text-success-fg" },
  dismissed: { label: "Dismissed", icon: CircleSlashIcon, className: "border-transparent bg-muted text-muted-foreground" },
  outdated: { label: "No longer applies", icon: HistoryIcon, className: "border-transparent bg-muted text-muted-foreground" },
}

/** Where one flag stands, in words a marketer understands (design: FlagStatusBadge). */
export function FlagStatusBadge({ status, className }: { status: FlagStatus; className?: string }) {
  const { label, icon: Icon, className: look } = LOOK[status]
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-medium whitespace-nowrap",
        look,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  )
}
