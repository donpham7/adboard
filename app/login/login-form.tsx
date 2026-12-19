"use client"

import { useActionState } from "react"

import { PasswordInput } from "@/components/auth/password-input"
import { Banner } from "@/components/common/banner"
import { Field } from "@/components/common/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { signIn, type SignInError, type SignInState } from "./actions"

const MESSAGES: Record<SignInError, { title: string; detail?: string }> = {
  missing: { title: "Enter your email and password" },
  credentials: {
    title: "That email and password don’t match",
    detail: "Check for typos and try again.",
  },
  rate_limited: {
    title: "Too many attempts",
    detail: "Wait a few minutes and try again.",
  },
  unavailable: {
    title: "Adboard can’t be reached",
    detail: "This is on our side, not yours. Try again in a moment.",
  },
}

export function LoginForm({
  next,
  notice,
}: {
  next?: string
  notice?: "no-access" | null
}) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(
    signIn,
    { error: null, email: "" }
  )
  const message = state.error ? MESSAGES[state.error] : null

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {message ? (
        <Banner tone="danger" title={message.title}>
          {message.detail}
        </Banner>
      ) : notice === "no-access" ? (
        <Banner tone="warning" title="This account doesn’t have access">
          Ask the person who invited you to send a new invite.
        </Banner>
      ) : null}

      <Field label="Work email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          defaultValue={state.email}
          required
          autoFocus
        />
      </Field>

      <Field label="Password" htmlFor="password">
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={state.error === "credentials" || undefined}
        />
      </Field>

      <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  )
}
