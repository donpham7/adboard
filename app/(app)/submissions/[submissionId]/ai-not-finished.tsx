"use client"

import { useTransition } from "react"
import { RotateCcwIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

import { retryAiCheckAction } from "../actions"

/** Shown above the flags when Claude didn't finish: the flags use each rule's general wording. */
export function AiNotFinished({
  submissionId,
  versionId,
  canRetry,
}: {
  submissionId: string
  versionId: string
  canRetry: boolean
}) {
  const [pending, start] = useTransition()

  return (
    <span className="flex flex-col items-start gap-1.5">
      <span>
        The AI check didn’t finish, so these flags use each rule’s general wording and AI rules weren’t checked.
      </span>
      {canRetry ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await retryAiCheckAction(submissionId, versionId)
              if (result.ok) toast.success("The AI check finished.")
              else toast.error(result.error)
            })
          }
        >
          <RotateCcwIcon />
          {pending ? "Checking…" : "Try again"}
        </Button>
      ) : null}
    </span>
  )
}
