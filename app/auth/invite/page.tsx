import { ClockIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { AuthCard, AuthTitle } from "@/components/auth/auth-card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ROLE_LABEL } from "@/lib/auth/roles"
import { createClient } from "@/lib/supabase/server"

import { AcceptForm } from "./accept-form"
import { loadInvitation, needsSetup } from "./load"

export const metadata: Metadata = { title: "Join Adboard" }

function NotUsable({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
        <ClockIcon className="size-[18px]" aria-hidden />
      </span>
      <AuthTitle>{title}</AuthTitle>
      <p className="text-muted-foreground">{children}</p>
      <Button
        variant="outline"
        className="w-full"
        nativeButton={false}
        render={<Link href="/login" />}
      >
        Go to sign in
      </Button>
    </div>
  )
}

async function InviteBody({
  searchParams,
}: {
  searchParams: PageProps<"/auth/invite">["searchParams"]
}) {
  const { invitation: invitationId, token } = await searchParams
  const invitation = await loadInvitation(invitationId)

  if (!invitation || typeof token !== "string" || !token) {
    return (
      <NotUsable title="This invite link isn’t complete">
        Open the whole link you were sent, or ask the person who invited you for a
        new one.
      </NotUsable>
    )
  }

  let resuming = false
  if (invitation.status === "accepted") {
    const supabase = await createClient()
    const { data } = await supabase.auth.getClaims()
    resuming =
      (data?.claims.email as string | undefined)?.toLowerCase() === invitation.email &&
      (await needsSetup(supabase, data!.claims.sub))
    if (!resuming) {
      return (
        <NotUsable title="You’ve already joined">
          This invite was accepted. Sign in with your email and password.
        </NotUsable>
      )
    }
  } else if (invitation.status !== "pending") {
    return (
      <NotUsable title="This invite is no longer valid">
        It was cancelled or has expired. Ask the person who invited you for a new
        one.
      </NotUsable>
    )
  }

  const place = invitation.workspaceName
    ? `${invitation.workspaceName} workspace`
    : "ClearPath Financial"

  return (
    <>
      <AuthTitle>Join Adboard</AuthTitle>
      <p className="-mt-2 text-muted-foreground">
        {resuming
          ? "Almost done. Set your name and password to finish."
          : "ClearPath’s marketing compliance review. Set your name and a password to get started."}
      </p>
      <div className="flex flex-col gap-1 rounded-md bg-muted p-3">
        <span className="font-medium">{invitation.email}</span>
        <span className="text-muted-foreground">
          {ROLE_LABEL[invitation.role]} · {place}
        </span>
      </div>
      <AcceptForm invitationId={invitation.id} token={token} />
    </>
  )
}

function InviteSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  )
}

export default function AcceptInvitePage({ searchParams }: PageProps<"/auth/invite">) {
  return (
    <AuthCard footer="Adboard is invite-only. Your invite link works for 24 hours.">
      <Suspense fallback={<InviteSkeleton />}>
        <InviteBody searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  )
}
