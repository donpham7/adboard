import { toast } from "sonner"

/** How long a decision waits before it's saved, so Undo is a real undo (design: Toast). */
export const UNDO_MS = 6000

type Result = { ok: true } | { ok: false; error: string }

const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; flush: () => void }>()

/** Submissions with a decision still waiting to save; Start next review passes over them. */
export function pendingSubmissionIds(): string[] {
  return [...pending.keys()]
}

/**
 * Holds a review decision for UNDO_MS, showing a toast with Undo, then saves it. Lives at
 * module level so it survives moving on to the next submission. Leaving the app saves
 * anything still waiting.
 */
export function holdDecision({
  submissionId,
  message,
  save,
  onUndo,
  onFailed,
}: {
  submissionId: string
  message: string
  save: () => Promise<Result>
  onUndo: () => void
  onFailed: (error: string) => void
}) {
  pending.get(submissionId)?.flush()

  const flush = () => {
    const entry = pending.get(submissionId)
    if (!entry) return
    clearTimeout(entry.timer)
    pending.delete(submissionId)
    void save()
      .then((result) => {
        if (!result.ok) onFailed(result.error)
      })
      .catch(() => onFailed("Couldn’t save the decision. Check your connection."))
  }
  pending.set(submissionId, { timer: setTimeout(flush, UNDO_MS), flush })

  toast.success(message, {
    duration: UNDO_MS,
    action: {
      label: "Undo",
      onClick: () => {
        const entry = pending.get(submissionId)
        if (!entry) return
        clearTimeout(entry.timer)
        pending.delete(submissionId)
        onUndo()
      },
    },
  })
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    for (const entry of [...pending.values()]) entry.flush()
  })
}
