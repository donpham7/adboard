import type { Metadata } from "next"
import { Suspense } from "react"

import { AuthCard, AuthTitle } from "@/components/auth/auth-card"

import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "Sign in" }

async function LoginFormWithParams({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"]
}) {
  const { next, error } = await searchParams
  return (
    <LoginForm
      next={typeof next === "string" ? next : undefined}
      notice={error === "no-access" ? "no-access" : null}
    />
  )
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard>
      <AuthTitle>Sign in to Adboard</AuthTitle>
      <Suspense fallback={<LoginForm />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  )
}
