import { cn } from "cn"
import Link from "next/link"

import { hasChanges, type DiffPart } from "@/lib/submissions/word-diff"

/** The changes from an earlier version, inline: removed words crossed out in red, added words in green. */
export function CompareText({
  parts,
  from,
  to,
  closeHref,
}: {
  parts: DiffPart[]
  from: number
  to: number
  /** Back to the version on its own. */
  closeHref: string
}) {
  return (
    <section aria-label={`Changes from version ${from} to version ${to}`} className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          Changes from version {from} to version {to}
        </span>
        <Link href={closeHref} className="ml-auto rounded-sm underline underline-offset-3 hover:text-foreground">
          Stop comparing
        </Link>
      </div>
      {hasChanges(parts) ? (
        <p className="px-4 py-4 text-[15px] leading-7 break-words whitespace-pre-wrap">
          {parts.map((part, i) =>
            part.kind === "removed" ? (
              <del key={i} className="rounded-sm bg-danger-bg text-danger-fg">
                {part.text}
              </del>
            ) : part.kind === "added" ? (
              <ins
                key={i}
                className={cn(
                  "rounded-sm bg-success-bg text-success-fg no-underline",
                  parts[i - 1]?.kind === "removed" && "ms-1",
                )}
              >
                {part.text}
              </ins>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
        </p>
      ) : (
        <p className="px-4 py-6 text-center text-muted-foreground">The text is the same in both versions.</p>
      )}
    </section>
  )
}
