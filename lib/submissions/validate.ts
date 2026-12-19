import {
  NOTE_MAX,
  TITLE_MAX,
  isChannel,
  isProduct,
  type Channel,
  type Product,
} from "./labels"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value)
}

export type NewSubmissionFieldErrors = Partial<
  Record<"title" | "product" | "channel" | "workspaceId", string>
>

export type NewSubmission = {
  workspaceId: string
  title: string
  product: Product
  channel: Channel
}

type Result<T, E> = { ok: true; value: T } | { ok: false; errors: E }

/** Checks the New submission form. The database checks access again on insert. */
export function parseNewSubmission(input: {
  workspaceId: unknown
  title: unknown
  product: unknown
  channel: unknown
}): Result<NewSubmission, NewSubmissionFieldErrors> {
  const errors: NewSubmissionFieldErrors = {}
  const title = typeof input.title === "string" ? input.title.trim().replace(/\s+/g, " ") : ""

  if (!title) errors.title = "Give it a name reviewers will recognize."
  else if (title.length > TITLE_MAX) errors.title = `Keep it under ${TITLE_MAX} characters.`
  if (!isProduct(input.product)) errors.product = "Choose the product it promotes."
  if (!isChannel(input.channel)) errors.channel = "Choose where it will run."
  if (!isUuid(input.workspaceId)) errors.workspaceId = "Choose a workspace."

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      workspaceId: input.workspaceId as string,
      title,
      product: input.product as Product,
      channel: input.channel as Channel,
    },
  }
}

/** The optional note sent with a submission: trimmed, empty becomes null. */
export function parseNote(value: unknown): { ok: true; note: string | null } | { ok: false; error: string } {
  const note = typeof value === "string" ? value.trim() : ""
  if (note.length > NOTE_MAX) return { ok: false, error: `Keep the note under ${NOTE_MAX} characters.` }
  return { ok: true, note: note || null }
}
