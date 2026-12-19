"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { CopyField } from "@/components/common/copy-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import { cancelInvite, copyInviteLink } from "./actions"

export function PendingInviteActions({ id, email }: { id: string; email: string }) {
  const [pending, startTransition] = useTransition()
  const [fallbackLink, setFallbackLink] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  function copy() {
    startTransition(async () => {
      const result = await copyInviteLink(id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      try {
        await navigator.clipboard.writeText(result.link)
        toast.success("Invite link copied", {
          description: "It works for 24 hours. Older links for this invite stop working.",
        })
      } catch {
        // Some browsers block copying after a network call; show it to copy by hand.
        setFallbackLink(result.link)
      }
    })
  }

  function cancel() {
    startTransition(async () => {
      const result = await cancelInvite(id)
      setConfirming(false)
      if (result.error) toast.error(result.error)
      else toast.success(`Invite for ${email} cancelled`)
    })
  }

  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={copy} disabled={pending}>
        Copy link
      </Button>
      <Button variant="danger-ghost" size="sm" onClick={() => setConfirming(true)} disabled={pending}>
        Cancel
      </Button>

      <Dialog open={fallbackLink !== null} onOpenChange={(o) => !o && setFallbackLink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite link for {email}</DialogTitle>
            <DialogDescription>It works for 24 hours.</DialogDescription>
          </DialogHeader>
          {fallbackLink ? <CopyField value={fallbackLink} label="Invite link" /> : null}
          <DialogFooter>
            <DialogClose render={<Button variant="primary" />}>Done</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel the invite for {email}?</DialogTitle>
            <DialogDescription>
              Links you’ve already sent stop working. You can invite them again later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" autoFocus />}>Keep invite</DialogClose>
            <Button variant="destructive" onClick={cancel} disabled={pending}>
              Cancel invite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
