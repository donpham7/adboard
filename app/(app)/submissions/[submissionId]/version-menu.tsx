"use client"

import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { versionHref } from "@/lib/submissions/versions"

/** "Version 2 ⌄": switch to another sent version, or compare this one with an earlier one. */
export function VersionMenu({
  submissionId,
  versions,
  viewed,
  compare,
}: {
  submissionId: string
  /** Every sent version's number. */
  versions: number[]
  viewed: number
  compare: number | null
}) {
  const router = useRouter()
  const newestFirst = [...versions].sort((a, b) => b - a)
  const latest = newestFirst[0]
  const earlier = newestFirst.filter((n) => n < viewed)
  const go = (to: number, against: number | null = null) =>
    router.push(versionHref(submissionId, { viewed: to, latest, compare: against }))

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="-my-1 shrink-0 text-foreground" />}>
        Version {viewed}
        <ChevronDownIcon className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {newestFirst.map((n) => (
          <DropdownMenuItem key={n} onClick={() => go(n)}>
            <span className="flex-1">Version {n}</span>
            {n === latest ? <span className="text-xs text-muted-foreground">Latest</span> : null}
            {n === viewed && compare === null ? <CheckIcon /> : <span className="size-4" aria-hidden />}
          </DropdownMenuItem>
        ))}
        {earlier.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            {earlier.map((n) => (
              <DropdownMenuItem key={n} onClick={() => go(viewed, n)}>
                <span className="flex-1">Compare with version {n}</span>
                {compare === n ? <CheckIcon /> : <span className="size-4" aria-hidden />}
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
