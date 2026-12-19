const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
const shortDateYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
})
const fullDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/**
 * When something happened, the way people say it: "Just now", "5 minutes ago",
 * "3 hours ago", "Yesterday", "Mar 3", or "Mar 3, 2025" for another year.
 */
export function formatWhen(value: string | Date, now: Date = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value
  const diff = now.getTime() - date.getTime()

  if (diff < MINUTE) return "Just now"
  if (diff < HOUR) {
    const minutes = Math.floor(diff / MINUTE)
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`
  }
  if (diff < DAY && date.getDate() === now.getDate()) {
    const hours = Math.floor(diff / HOUR)
    return `${hours} ${hours === 1 ? "hour" : "hours"} ago`
  }
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday"
  if (date.getFullYear() === now.getFullYear()) return shortDate.format(date)
  return shortDateYear.format(date)
}

/** The exact time, for tooltips: "Dec 18, 2026, 3:04 PM". */
export function formatExact(value: string | Date): string {
  return fullDate.format(typeof value === "string" ? new Date(value) : value)
}

/** How long something has waited, short: "Just now", "45 min", "3 hours", "2 days". */
export function formatAge(value: string | Date, now: Date = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value
  const diff = Math.max(0, now.getTime() - date.getTime())
  if (diff < MINUTE) return "Just now"
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min`
  if (diff < DAY) {
    const hours = Math.floor(diff / HOUR)
    return `${hours} ${hours === 1 ? "hour" : "hours"}`
  }
  const days = Math.floor(diff / DAY)
  return `${days} ${days === 1 ? "day" : "days"}`
}

const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" })

/** The time of day: "3:04 PM". */
export function formatTime(value: string | Date): string {
  return clock.format(typeof value === "string" ? new Date(value) : value)
}
