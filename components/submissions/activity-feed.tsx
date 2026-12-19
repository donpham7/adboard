import {
  Ban,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDot,
  CircleSlash,
  Check,
  FilePlus,
  Flag,
  FolderInput,
  History,
  PenLine,
  ListChecks,
  MessageSquare,
  RotateCcw,
  Send,
  Undo2,
  UserCheck,
  UserPlus,
  type LucideIcon,
} from "lucide-react"

import { cn } from "cn"

import { formatExact, formatWhen } from "@/lib/format"
import type { ActivityIcon, ActivityItem } from "@/lib/review/activity"

const ICONS: Record<ActivityIcon, LucideIcon> = {
  created: FilePlus,
  sent: Send,
  check: ListChecks,
  "check-failed": CircleAlert,
  claimed: UserCheck,
  assigned: UserPlus,
  flag: Flag,
  confirmed: CircleDot,
  dismissed: CircleSlash,
  reopened: RotateCcw,
  fixed: Check,
  outdated: History,
  comment: MessageSquare,
  wording: PenLine,
  approved: CircleCheck,
  changes: Undo2,
  rejected: Ban,
  withdrawn: CircleSlash,
  moved: FolderInput,
  other: Circle,
}

/** A submission's history, oldest first, on a hairline timeline (design/DESIGN.md "ActivityFeed"). */
export function ActivityFeed({ items, className }: { items: ActivityItem[]; className?: string }) {
  if (items.length === 0) {
    return <p className={cn("p-4 text-[13px] text-muted-foreground", className)}>Nothing has happened yet.</p>
  }

  return (
    <ol className={cn("p-4", className)}>
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? Circle
        return (
          <li key={item.id} className="group relative flex gap-3 pb-4 last:pb-0">
            <span aria-hidden className="absolute top-6 bottom-0 left-[11px] w-px bg-border group-last:hidden" />
            <span
              aria-hidden
              className="relative flex size-6 flex-none items-center justify-center rounded-full border border-border bg-card text-muted-foreground"
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[13px] leading-5 break-words">
                {item.who ? <span className="font-medium">{item.who}</span> : null}
                {item.who ? " " : null}
                {item.text}
              </p>
              {item.detail ? (
                <blockquote className="mt-1.5 border-l-2 border-border pl-2.5 text-[13px] leading-5 whitespace-pre-line break-words text-muted-foreground">
                  {item.detail}
                </blockquote>
              ) : null}
              <time
                dateTime={item.time}
                title={formatExact(item.time)}
                suppressHydrationWarning
                className="mt-0.5 block text-xs text-muted-foreground"
              >
                {formatWhen(item.time)}
              </time>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
