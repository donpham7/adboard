import { CircleAlertIcon } from "lucide-react"
import { cn } from "cn"

/**
 * A label, a control, then a hint or an error (design/DESIGN.md "Field").
 * Pass `htmlFor` matching the control's id, and give the control
 * `aria-describedby={describedBy(id, { error, hint })}`.
 */
export function describedBy(
  id: string,
  { error, hint }: { error?: string | null; hint?: React.ReactNode }
) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: React.ReactNode
  htmlFor: string
  hint?: React.ReactNode
  error?: string | null
  optional?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] leading-[18px] font-medium">
        {label}
        {optional ? (
          <span className="font-normal text-muted-foreground"> (optional)</span>
        ) : null}
      </label>
      {children}
      {error ? (
        <span
          id={`${htmlFor}-error`}
          className="flex items-center gap-1 text-xs text-danger-fg"
        >
          <CircleAlertIcon className="size-3.5 flex-none" aria-hidden />
          {error}
        </span>
      ) : hint ? (
        <span id={`${htmlFor}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </div>
  )
}
