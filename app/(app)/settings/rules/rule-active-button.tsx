"use client"

import { useTransition } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

import { setRuleActive } from "./rules-actions"

/** Switches a rule on or off; rules are never deleted. */
export function RuleActiveButton({ id, title, active }: { id: string; title: string; active: boolean }) {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      aria-label={`${active ? "Switch off" : "Switch on"} ${title}`}
      onClick={() =>
        startTransition(async () => {
          const result = await setRuleActive(id, !active)
          if (result.ok) toast.success(active ? `Switched off “${title}”` : `Switched on “${title}”`)
          else toast.error(result.error ?? "That didn’t work. Try again.")
        })
      }
    >
      {active ? "Switch off" : "Switch on"}
    </Button>
  )
}
