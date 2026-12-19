import { cn } from "cn"

/**
 * A bordered card table (design: `card` rows inside a `radius-lg` table on
 * `background`, 32px header). Rows are plain `<tr>`s passed as children.
 */
export function DataTable({
  head,
  children,
  label,
}: {
  head: { label: string; className?: string }[]
  children: React.ReactNode
  label: string
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <table className="w-full border-collapse text-left" aria-label={label}>
        <thead>
          <tr className="h-8 border-b bg-background text-muted-foreground">
            {head.map((h) => (
              <th key={h.label} scope="col" className={cn("px-3 font-medium", h.className)}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:h-10 [&>tr:not(:last-child)]:border-b">{children}</tbody>
      </table>
    </div>
  )
}
