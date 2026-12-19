// A version's check runs after Send returns, on a best-effort basis: if the server stops
// partway, its run stays "running". After this long it counts as stopped, so the page stops
// showing "Checking…" and approval no longer waits for it (the database uses the same 10
// minutes, in private.review_decisions_apply).
export const CHECK_STOPPED_AFTER_MS = 10 * 60 * 1000

type Run = { status: string; started_at: string | null; created_at: string }

/** The run's status, with a run that has been "running" for too long shown as failed. */
export function runStatus(run: Run, now = Date.now()): string {
  if (run.status !== "pending" && run.status !== "running") return run.status
  const started = Date.parse(run.started_at ?? run.created_at)
  return Number.isFinite(started) && now - started > CHECK_STOPPED_AFTER_MS ? "failed" : run.status
}
