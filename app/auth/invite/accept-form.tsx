"use client"

import { CheckIcon, CircleIcon } from "lucide-react"
import { useActionState, useState } from "react"

import { PasswordInput } from "@/components/auth/password-input"
import { Banner } from "@/components/common/banner"
import { Field, describedBy } from "@/components/common/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MIN_PASSWORD_LENGTH } from "@/lib/invites/validate"
import { cn } from "cn"

import { acceptInvite, type AcceptState } from "./actions"

export function AcceptForm({
  invitationId,
  token,
}: {
  invitationId: string
  token: string
}) {
  const [state, formAction, pending] = useActionState<AcceptState, FormData>(
    acceptInvite,
    {}
  )
  const [password, setPassword] = useState("")
  const longEnough = password.length >= MIN_PASSWORD_LENGTH

  if (state.error === "expired" || state.error === "invalid") {
    return (
      <Banner tone="warning" title="This invite link no longer works">
        It may have expired (links work for 24 hours) or been replaced by a newer
        one. Ask the person who invited you for a new link.
      </Banner>
    )
  }

  const nameError = state.fieldErrors?.name
  const passwordError = state.fieldErrors?.password

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="invitation" value={invitationId} />
      <input type="hidden" name="token" value={token} />

      {state.error === "failed" ? (
        <Banner tone="danger" title="We couldn’t finish setting up your account">
          This is on our side, not yours. Try again in a moment.
        </Banner>
      ) : null}

      <Field label="Your name" htmlFor="name" error={nameError}>
        <Input
          id="name"
          name="name"
          autoComplete="name"
          defaultValue={state.name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={describedBy("name", { error: nameError })}
          autoFocus
        />
      </Field>

      <Field label="Create a password" htmlFor="password" error={passwordError}>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby="password-rules"
        />
        <ul id="password-rules" className="mt-1 flex flex-col gap-0.5 text-xs">
          <li
            className={cn(
              "flex items-center gap-1.5",
              longEnough ? "text-success-fg" : "text-muted-foreground"
            )}
          >
            {longEnough ? (
              <CheckIcon className="size-3" aria-hidden />
            ) : (
              <CircleIcon className="size-3" aria-hidden />
            )}
            At least {MIN_PASSWORD_LENGTH} characters
          </li>
        </ul>
      </Field>

      <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full">
        {pending ? "Creating your account…" : "Create account"}
      </Button>
    </form>
  )
}
