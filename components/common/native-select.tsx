import { ChevronDownIcon } from "lucide-react"
import { cn } from "cn"

/**
 * A plain <select> styled like the design's Select trigger. Native, so it
 * submits with forms and works with every keyboard and screen reader.
 */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        {...props}
        className={cn(
          "h-8 w-full min-w-0 appearance-none rounded-md border border-input bg-card pr-8 pl-2.5 text-[13px] leading-[18px] text-foreground shadow-xs disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger-solid",
          className
        )}
      >
        {children}
      </select>
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  )
}
