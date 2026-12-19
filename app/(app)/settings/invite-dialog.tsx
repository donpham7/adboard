"use client"

import { UserPlusIcon } from "lucide-react"
import { useActionState, useState } from "react"

import { Banner } from "@/components/common/banner"
import { CopyField } from "@/components/common/copy-field"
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
import { ROLE_HINT, ROLE_LABEL, inviteNeedsWorkspace, type Role } from "@/lib/auth/roles"

import { inviteUser, type InviteState } from "./actions"

export function InviteDialog({
  roles,
  partnerWorkspaces,
}: {
  roles: Role[]
  partnerWorkspaces: { id: string; name: string }[]
}) {
  const [open, setOpen] = useState(false)
  // Remount the form each time the modal opens, so it starts empty.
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
        <UserPlusIcon />
        Invite person
      </DialogTrigger>
      <DialogContent>
        <InviteForm key={formKey} roles={roles} partnerWorkspaces={partnerWorkspaces} />
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({
  roles,
  partnerWorkspaces,
}: {
  roles: Role[]
  partnerWorkspaces: { id: string; name: string }[]
}) {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(inviteUser, {})
  const [role, setRole] = useState<Role>(roles[0])
  const errors = state.fieldErrors ?? {}

  if (state.link) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Invite ready for {state.email}</DialogTitle>
          <DialogDescription>
            Send them this link yourself, by email or chat. It works for 24 hours, and you
            can copy a new one from the list any time.
          </DialogDescription>
        </DialogHeader>
        <CopyField value={state.link} label="Invite link" />
        <DialogFooter>
          <DialogClose render={<Button variant="primary" />}>Done</DialogClose>
        </DialogFooter>
      </>
    )
  }

  return (
    <form action={formAction} className="contents" noValidate>
      <DialogHeader>
        <DialogTitle>Invite person</DialogTitle>
        <DialogDescription>
          You’ll get a link to send them. They set their own password.
        </DialogDescription>
      </DialogHeader>

      {state.error ? <Banner tone="danger" title={state.error} /> : null}

      <Field label="Email" htmlFor="invite-email" error={errors.email}>
        <Input
          id="invite-email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="name@company.com"
          defaultValue={state.values?.email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy("invite-email", { error: errors.email })}
          autoFocus
        />
      </Field>

      {roles.length > 1 ? (
        <Field
          label="Role"
          htmlFor="invite-role"
          hint={ROLE_HINT[role]}
          error={errors.role}
        >
          <NativeSelect
            id="invite-role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            aria-describedby={describedBy("invite-role", {
              error: errors.role,
              hint: ROLE_HINT[role],
            })}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <>
          <input type="hidden" name="role" value={roles[0]} />
          <p className="text-muted-foreground">
            They’ll join as a {ROLE_LABEL[roles[0]].toLowerCase()}. {ROLE_HINT[roles[0]]}
          </p>
        </>
      )}

      {inviteNeedsWorkspace(role) ? (
        <Field label="Partner workspace" htmlFor="invite-workspace" error={errors.workspace}>
          <NativeSelect
            id="invite-workspace"
            name="workspaceId"
            defaultValue={state.values?.workspaceId ?? ""}
            aria-invalid={errors.workspace ? true : undefined}
            aria-describedby={describedBy("invite-workspace", { error: errors.workspace })}
          >
            <option value="" disabled>
              Choose a workspace
            </option>
            {partnerWorkspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Creating link…" : "Create invite link"}
        </Button>
      </DialogFooter>
    </form>
  )
}
