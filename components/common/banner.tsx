import {
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  InfoIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"

type Tone = "info" | "warning" | "danger" | "success" | "neutral"

const TONE: Record<Tone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: "bg-info-bg border-info-border", icon: "text-info-fg", Icon: InfoIcon },
  warning: {
    box: "bg-warning-bg border-warning-border",
    icon: "text-warning-fg",
    Icon: TriangleAlertIcon,
  },
  danger: {
    box: "bg-danger-bg border-danger-border",
    icon: "text-danger-fg",
    Icon: CircleAlertIcon,
  },
  success: {
    box: "bg-success-bg border-success-border",
    icon: "text-success-fg",
    Icon: CircleCheckIcon,
  },
  neutral: { box: "bg-card border-border", icon: "text-muted-foreground", Icon: ClockIcon },
}

/** An inline message at the top of a pane (design/DESIGN.md "Banner"). */
export function Banner({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: Tone
  title?: React.ReactNode
  children?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const t = TONE[tone]
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] leading-[18px]",
        t.box,
        className
      )}
    >
      <t.Icon className={cn("mt-px size-4 flex-none", t.icon)} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title ? <span className="font-medium text-foreground">{title}</span> : null}
        {children ? <span className="text-muted-foreground">{children}</span> : null}
      </div>
      {action ? <div className="flex-none self-center">{action}</div> : null}
    </div>
  )
}
