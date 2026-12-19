import {
  BanIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  ContrastIcon,
  Undo2Icon,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"

import { STATUS_LABEL, type SubmissionStatus } from "@/lib/submissions/labels"

const ICON: Record<SubmissionStatus, LucideIcon> = {
  draft: CircleDashedIcon,
  in_review: ContrastIcon,
  changes_requested: Undo2Icon,
  approved: CircleCheckIcon,
  rejected: BanIcon,
  withdrawn: CircleSlashIcon,
}

const ICON_COLOR: Record<SubmissionStatus, string> = {
  draft: "text-muted-foreground",
  in_review: "text-info-fg",
  changes_requested: "text-warning-fg",
  approved: "text-success-fg",
  rejected: "text-danger-fg",
  withdrawn: "text-muted-foreground",
}

const TONE: Record<SubmissionStatus, string> = {
  draft: "text-muted-foreground bg-muted border-border",
  in_review: "text-info-fg bg-info-bg border-info-border",
  changes_requested: "text-warning-fg bg-warning-bg border-warning-border",
  approved: "text-success-fg bg-success-bg border-success-border",
  rejected: "text-danger-fg bg-danger-bg border-danger-border",
  withdrawn: "text-muted-foreground bg-muted border-border",
}

/**
 * The submission's status, always icon plus word (design: StatusBadge).
 * `plain` drops the tint for table rows.
 */
export function StatusBadge({
  status,
  plain = false,
  className,
}: {
  status: SubmissionStatus
  plain?: boolean
  className?: string
}) {
  const Icon = ICON[status]
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap",
        plain
          ? "text-foreground"
          : cn("h-6 rounded-md border px-2 text-xs font-medium", TONE[status]),
        className,
      )}
    >
      <Icon className={cn("size-3.5 shrink-0", plain && ICON_COLOR[status])} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  )
}
