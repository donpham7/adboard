"use client"

import { PlusIcon, UserPlusIcon } from "lucide-react"
import { useActionState, useState, useTransition } from "react"
import { toast } from "sonner"

import { Banner } from "@/components/common/banner"
import { Field, describedBy } from "@/components/common/field"
import { NativeSelect } from "@/components/common/native-select"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

import { addWorkspaceMember, createPartnerWorkspace, type WorkspaceState } from "./actions"

export function NewWorkspaceDialog() {
  const [open, setOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setFormKey((k) => k + 1)
      }}
    >
      <DialogTrigger render={<Button variant="primary" />}>
        <PlusIcon />
        New partner workspace
      </DialogTrigger>
      <DialogContent>
        <NewWorkspaceForm key={formKey} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function NewWorkspaceForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<WorkspaceState, FormData>(
    async (prev, formData) => {
      const result = await createPartnerWorkspace(prev, formData)
      if (result.ok) {
        toast.success(`${String(formData.get("name")).trim()} workspace created`)
        onDone()
      }
      return result
    },
    {}
  )
  return (
    <form action={formAction} className="contents" noValidate>
      <DialogHeader>
        <DialogTitle>New partner workspace</DialogTitle>
        <DialogDescription>
          One per affiliate partner. Invite their people once it exists.
        </DialogDescription>
      </DialogHeader>
      <Field label="Partner name" htmlFor="workspace-name" error={state.error}>
        <Input
          id="workspace-name"
          name="name"
          placeholder="LoanCompareSite"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={describedBy("workspace-name", { error: state.error })}
          autoFocus
        />
      </Field>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <Button type="submit" variant="primary" disabled={pending}>
          Create workspace
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AddPersonDialog({
  workspace,
  candidates,
}: {
  workspace: { id: string; name: string }
  candidates: { id: string; name: string; label: string }[]
}) {
  const [open, setOpen] = useState(false)
  const [userId, setUserId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function add() {
    if (!userId) {
      setError("Choose a person.")
      return
    }
    startTransition(async () => {
      const result = await addWorkspaceMember(workspace.id, userId)
      if (result.error) {
        setError(result.error)
        return
      }
      const who = candidates.find((c) => c.id === userId)?.name ?? "They"
      toast.success(`${who} added to ${workspace.name}`)
      setOpen(false)
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setUserId("")
          setError(null)
        }
      }}
    >
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
        <UserPlusIcon />
        Add person
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a person to {workspace.name}</DialogTitle>
          <DialogDescription>
            For people who already have an account. Invite anyone new from People.
          </DialogDescription>
        </DialogHeader>
        {candidates.length === 0 ? (
          <Banner tone="neutral" title="Everyone who can join is already here">
            Invite someone new from the People tab.
          </Banner>
        ) : (
          <Field label="Person" htmlFor={`add-${workspace.id}`} error={error}>
            <NativeSelect
              id={`add-${workspace.id}`}
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value)
                setError(null)
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(`add-${workspace.id}`, { error })}
            >
              <option value="" disabled>
                Choose a person
              </option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
          <Button
            variant="primary"
            onClick={add}
            disabled={pending || candidates.length === 0}
          >
            Add to workspace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
