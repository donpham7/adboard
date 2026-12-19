import { cn } from "cn"

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

/** A person's initials, neutral only (design/DESIGN.md "Avatar"). */
export function PersonAvatar({
  name,
  size = "sm",
  className,
}: {
  name: string
  size?: "sm" | "md"
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-full bg-selected font-semibold tracking-[0.02em] text-foreground",
        size === "md" ? "size-6 text-[11px]" : "size-5 text-[10px]",
        className
      )}
    >
      {initials(name)}
    </span>
  )
}
