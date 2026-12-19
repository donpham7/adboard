"use client"

import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { useTransition } from "react"
import { toast } from "sonner"

import { PersonAvatar } from "@/components/common/person-avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { assignSubmission } from "../review-actions"

type Person = { id: string; name: string }

/** Who's reviewing it: compliance staff take it, hand it to a colleague, or let it go. */
export function AssigneeMenu({
  submissionId,
  assignee,
  staff,
  currentUserId,
}: {
  submissionId: string
  assignee: Person | null
  staff: Person[]
  currentUserId: string
}) {
  const [pending, startTransition] = useTransition()

  function assign(id: string | null) {
    startTransition(async () => {
      const result = await assignSubmission(submissionId, id)
      if (!result.ok) toast.error(result.error)
    })
  }

  const others = staff.filter((p) => p.id !== currentUserId)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="sm" disabled={pending} aria-label="Reviewer" />}
      >
        {assignee ? <PersonAvatar name={assignee.name} /> : <span className="size-5 rounded-full border border-dashed" aria-hidden />}
        <span className="max-w-32 truncate">{assignee ? (assignee.id === currentUserId ? "You" : assignee.name) : "Unassigned"}</span>
        <ChevronDownIcon className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {assignee?.id !== currentUserId ? (
          <DropdownMenuItem onClick={() => assign(currentUserId)}>Assign to me</DropdownMenuItem>
        ) : null}
        {others.map((p) => (
          <DropdownMenuItem key={p.id} onClick={() => assign(p.id)}>
            <PersonAvatar name={p.name} />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            {assignee?.id === p.id ? <CheckIcon /> : null}
          </DropdownMenuItem>
        ))}
        {assignee ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => assign(null)}>Unassign</DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
