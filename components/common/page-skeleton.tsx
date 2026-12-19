import { Skeleton } from "@/components/ui/skeleton"

/** Placeholder for a page header and a list while it loads. */
export function PageSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-6 px-8 pt-6" aria-hidden>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="overflow-hidden rounded-lg border bg-card">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-10 items-center gap-4 border-b px-3 last:border-b-0">
            <Skeleton className="h-3" style={{ width: `${40 + ((i * 17) % 35)}%` }} />
            <Skeleton className="ml-auto h-3 w-16" />
          </div>
        ))}
      </div>
    </div>
  )
}
