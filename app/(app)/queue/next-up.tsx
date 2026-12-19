"use client"

import { ArrowRightIcon, CircleCheckIcon, ClockAlertIcon, Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { toast } from "sonner"

import { RiskScore } from "@/components/submissions/risk-score"
import { Button } from "@/components/ui/button"

import { claimSubmission, startNextReview } from "../submissions/review-actions"

export type NextUpItem = {
  id: string
  risk: number | null
  title: string
  workspace: string
  version: number
  /** "Overdue, waiting 3 days", shown in red with a clock. */
  overdue: string | null
  /** The plain reason it's next: "High risk, 3 flags to review". */
  reason: string | null
}

/** Opens the reviewer's next submission (assigning it to them), the same way the database picks it. */
function useStartNext() {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function start() {
    startTransition(async () => {
      try {
        const id = await startNextReview()
        if (!id) {
          toast("Nothing left to review")
          router.refresh()
          return
        }
        router.push(`/submissions/${id}`)
      } catch {
        toast.error("Couldn’t open the next review. Try again.")
      }
    })
  }

  return { pending, start }
}

function StartButton({ pending, onClick, children }: { pending: boolean; onClick: () => void; children: string }) {
  return (
    <Button
      variant="primary"
      size="lg"
      className="px-4 text-sm"
      onClick={onClick}
      disabled={pending}
      aria-busy={pending || undefined}
      title="Opens it and assigns it to you"
    >
      {children}
      {pending ? (
        <Loader2Icon className="animate-spin" aria-hidden />
      ) : (
        <ArrowRightIcon aria-hidden />
      )}
    </Button>
  )
}

/**
 * The queue's one call to action (design/DESIGN.md "NextUp"): the next submission, why it's
 * next, and Start next review. With no item it says you're all caught up and, when there is
 * unassigned work, offers to take the next one.
 */
export function NextUp({
  item,
  unassigned,
  doneText,
}: {
  item: NextUpItem | null
  unassigned: number
  doneText: string
}) {
  const { pending, start } = useStartNext()

  if (!item) {
    return (
      <section
        aria-label="Next review"
        className="flex items-center gap-4 rounded-lg border bg-card px-5 py-4 shadow-xs"
      >
        <span className="grid size-9 flex-none place-items-center rounded-full bg-success-bg text-success-fg">
          <CircleCheckIcon className="size-[18px]" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-[15px] leading-[22px] font-semibold">You’re all caught up</p>
          <p className="text-[13px] leading-[18px] text-muted-foreground">{doneText}</p>
        </div>
        {unassigned > 0 ? (
          <StartButton pending={pending} onClick={start}>
            {`Take the next unassigned (${unassigned})`}
          </StartButton>
        ) : null}
      </section>
    )
  }

  return (
    <section
      aria-label="Next review"
      className="flex items-center gap-4 rounded-lg border bg-card px-5 py-4 shadow-xs"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[11px] leading-4 font-medium tracking-[0.04em] text-muted-foreground uppercase">
          Up next
        </span>
        <span className="flex min-w-0 items-center gap-2.5">
          <RiskScore score={item.risk} />
          <span className="truncate text-[15px] leading-[22px] font-semibold">{item.title}</span>
          <span className="min-w-0 truncate text-[13px] leading-[18px] text-muted-foreground">
            {item.workspace} · version {item.version}
          </span>
        </span>
        {item.overdue || item.reason ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {item.overdue ? (
              <span className="flex items-center gap-1 text-danger-fg">
                <ClockAlertIcon className="size-3.5" aria-hidden />
                {item.overdue}
              </span>
            ) : null}
            {item.reason ? <span>{item.reason}</span> : null}
          </span>
        ) : null}
      </div>
      <StartButton pending={pending} onClick={start}>
        Start next review
      </StartButton>
    </section>
  )
}

/** Takes an unassigned row. Sits above the row's full-row link so it gets the click. */
export function ClaimButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition()

  function claim() {
    startTransition(async () => {
      try {
        const result = await claimSubmission(id)
        if (!result.ok) toast.error(result.error)
      } catch {
        toast.error("Couldn’t claim it. Try again.")
      }
    })
  }

  return (
    <Button
      variant="ghost"
      size="xs"
      className="relative z-10"
      onClick={claim}
      disabled={pending}
      aria-busy={pending || undefined}
      aria-label={`Claim ${title}`}
    >
      {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
      Claim
    </Button>
  )
}
