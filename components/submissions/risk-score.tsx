import { cn } from "cn"

import { RISK_LEVEL_LABEL, riskLevel, type RiskLevel } from "@/lib/queue/views"

export { riskLevel, type RiskLevel }

const TONE: Record<RiskLevel, string> = {
  high: "bg-danger-bg text-danger-fg border-danger-border",
  medium: "bg-warning-bg text-warning-fg border-warning-border",
  low: "bg-muted text-foreground border-border",
}

/**
 * The submission's 1–10 risk score as a tinted chip (design/DESIGN.md "RiskScore"). Rows use
 * the bare number, with the band in its tooltip; `label` spells the band out ("High risk | 7")
 * for the submission header. A plain component, so server and client code can both use it.
 */
export function RiskScore({
  score,
  label = false,
  className,
}: {
  score: number | null
  label?: boolean
  className?: string
}) {
  const level = riskLevel(score)
  const base =
    "inline-flex h-6 min-w-6 flex-none items-center justify-center gap-1.5 rounded-md border px-1.5 text-xs font-medium whitespace-nowrap tabular-nums"

  if (level === null || score === null) {
    return (
      <span
        className={cn(base, "border-border bg-card text-muted-foreground", label && "px-2", className)}
        title="Not scored yet"
      >
        {label ? "Not scored yet" : <><span aria-hidden>—</span><span className="sr-only">Not scored yet</span></>}
      </span>
    )
  }

  const words = RISK_LEVEL_LABEL[level]
  const description = `${words} (${score} out of 10)`

  if (label) {
    return (
      <span className={cn(base, "px-2", TONE[level], className)} title={description}>
        {words}
        <span aria-hidden className="h-3 w-px bg-current opacity-30" />
        {score}
        <span className="sr-only"> out of 10</span>
      </span>
    )
  }

  return (
    <span className={cn(base, TONE[level], className)} title={description}>
      <span aria-hidden>{score}</span>
      <span className="sr-only">{description}</span>
    </span>
  )
}
