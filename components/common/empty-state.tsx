import type { LucideIcon } from "lucide-react"
import { cn } from "cn"

/** What a list or pane shows when there is nothing in it (design/DESIGN.md "EmptyState"). */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1.5 px-6 py-12 text-center",
        className
      )}
    >
      <span className="mb-1.5 inline-flex size-10 items-center justify-center rounded-lg border bg-card text-muted-foreground shadow-xs">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="text-[15px] leading-[22px] font-semibold">{title}</p>
      {description ? (
        <p className="max-w-[360px] text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2.5">{action}</div> : null}
    </div>
  )
}
