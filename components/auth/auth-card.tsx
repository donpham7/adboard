import { Logo } from "@/components/brand/logo"

/** The centered sign-in layout: logo, card, footnote (design/screens/login.html). */
export function AuthCard({
  children,
  footer,
}: {
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6 pt-12 pb-28">
      <Logo size={28} wordmark textClassName="text-lg" />
      <div className="flex w-full max-w-[400px] flex-col gap-4 rounded-xl border bg-card p-8 shadow-sm">
        {children}
      </div>
      <p className="max-w-[360px] text-center text-xs text-muted-foreground">
        {footer ??
          "Adboard is invite-only. Need access? Ask your compliance manager or your ClearPath partner contact."}
      </p>
    </main>
  )
}

export function AuthTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="text-xl leading-7 font-semibold tracking-[-0.01em]">{children}</h1>
  )
}
