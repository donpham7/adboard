import { InfoIcon, OctagonAlertIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react"
import { cn } from "cn"

export type Severity = "high" | "medium" | "low"

const ICON: Record<Severity, LucideIcon> = {
  high: OctagonAlertIcon,
  medium: TriangleAlertIcon,
  low: InfoIcon,
}
const LABEL: Record<Severity, string> = { high: "High", medium: "Medium", low: "Low" }
const COLOR: Record<Severity, string> = {
  high: "text-danger-fg",
  medium: "text-warning-fg",
  low: "text-info-fg",
}
const PILL: Record<Severity, string> = {
  high: "bg-danger-bg border-danger-border",
  medium: "bg-warning-bg border-warning-border",
  low: "bg-info-bg border-info-border",
}

/** How serious a flag is: icon and word, never color alone (design: SeverityBadge). */
export function SeverityBadge({ severity, plain = false }: { severity: Severity; plain?: boolean }) {
  const Icon = ICON[severity]
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap",
        COLOR[severity],
        !plain && cn("h-6 rounded-md border px-2 text-xs font-medium", PILL[severity]),
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {LABEL[severity]}
    </span>
  )
}

export const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 }
