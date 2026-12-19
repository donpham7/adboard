import { cn } from "cn"

/** Page title row with optional actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
  children?: React.ReactNode
}) {
  return (
    <header className={cn("flex items-start gap-4 px-8 pt-6 pb-4", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-xl leading-7 font-semibold tracking-[-0.01em]">{title}</h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-none items-center gap-2">{actions}</div> : null}
    </header>
  )
}
