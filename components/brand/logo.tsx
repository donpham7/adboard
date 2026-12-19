import { cn } from "cn"

/**
 * The Adboard mark: a graphite rounded square holding a path that turns into a
 * check. Drawn with the theme tokens so it follows `--primary`. Standalone SVGs
 * live in design/assets/.
 */
export function Logo({
  size = 24,
  wordmark = false,
  textClassName,
  className,
}: {
  size?: number
  wordmark?: boolean
  textClassName?: string
  className?: string
}) {
  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="block flex-none"
      {...(wordmark
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": "ClearPath Adboard" })}
    >
      <rect width="24" height="24" rx="6" fill="var(--primary)" />
      <path
        d="M5.5 15.5h4.25l3-5.25h5.75"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeOpacity={0.45}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 12.25l3 3 6-7"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
  if (!wordmark) return <span className={className}>{mark}</span>
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {mark}
      <span
        className={cn("text-[15px] font-semibold tracking-[-0.01em]", textClassName)}
      >
        Adboard
      </span>
    </span>
  )
}
