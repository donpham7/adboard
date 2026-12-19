// Pure pieces of notifications: who gets a row, and what it says. No database here, so the
// wording and the skip-the-actor rule are easy to test (notify.ts does the reads and write).

export type NotificationRow = {
  userId: string
  title: string
  body: string
  url: string
}

export type Decision = "approved" | "changes_requested" | "rejected"

const TITLE_MAX = 120
const BODY_MAX = 500
const AD_TITLE_MAX = 80

/**
 * The rows to write: nobody is told about their own action, each person gets one row per
 * message, and anything malformed (no recipient, an off-site link) is dropped.
 */
export function prepareNotifications(rows: NotificationRow[], actorId: string | null): NotificationRow[] {
  const seen = new Set<string>()
  const out: NotificationRow[] = []
  for (const row of rows) {
    if (!row.userId || row.userId === actorId) continue
    if (!isInAppPath(row.url)) continue
    const title = clip(row.title.trim(), TITLE_MAX)
    const body = clip(row.body.trim(), BODY_MAX)
    if (!title || !body) continue
    const key = `${row.userId}\u0000${title}\u0000${body}\u0000${row.url}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ userId: row.userId, title, body, url: row.url })
  }
  return out
}

/** A path on this site. "//host" and "/\host" leave the site, so they don't count. */
export function isInAppPath(url: string): boolean {
  return /^\/([^/\\]|$)/.test(url) && url.length <= 500
}

export function submissionPath(submissionId: string) {
  return `/submissions/${submissionId}`
}

/** An ad's title as it appears in a message: in curly quotes, cut short if very long. */
export function quoted(title: string): string {
  return `“${clip(title.trim().replace(/\s+/g, " "), AD_TITLE_MAX) || "Untitled"}”`
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}

function issues(count: number) {
  return count === 1 ? "1 issue" : `${count} issues`
}

// ---------------------------------------------------------------------------
// Wording. Titles are short; the body names the person and the ad.
// ---------------------------------------------------------------------------

export function assignedMessage(actor: string, adTitle: string) {
  return { title: "Assigned to you", body: `${actor} gave you ${quoted(adTitle)} to review.` }
}

export function versionSentMessage(actor: string, adTitle: string, versionNumber: number) {
  if (versionNumber <= 1) {
    return { title: "Ready for review", body: `${actor} sent ${quoted(adTitle)} for review.` }
  }
  return {
    title: `Version ${versionNumber} is ready for review`,
    body: `${actor} sent version ${versionNumber} of ${quoted(adTitle)}.`,
  }
}

export function decisionMessage(actor: string, adTitle: string, decision: Decision, issueCount?: number) {
  switch (decision) {
    case "changes_requested":
      return {
        title: "Changes requested",
        body:
          issueCount && issueCount > 0
            ? `${actor} sent back ${quoted(adTitle)} with ${issues(issueCount)} to fix.`
            : `${actor} sent back ${quoted(adTitle)} with changes to make.`,
      }
    case "approved":
      return { title: "Approved", body: `${actor} approved ${quoted(adTitle)}. It’s cleared to go out.` }
    case "rejected":
      return { title: "Rejected", body: `${actor} rejected ${quoted(adTitle)}. Open it to see why.` }
  }
}

export function commentMessage(actor: string, adTitle: string) {
  return { title: "New reply", body: `${actor} replied to an issue on ${quoted(adTitle)}.` }
}
