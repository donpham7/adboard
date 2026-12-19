import { Suspense } from "react"

import { NotificationToasts } from "@/components/notifications/notification-toasts"
import { Sidebar, SidebarSkeleton } from "@/components/shell/sidebar"

/** Signed-in pages: sidebar on the left, the page fills the rest. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex h-dvh overflow-hidden">
      <Suspense fallback={<SidebarSkeleton />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
      {/* Reads the pathname, which can wait on request data under Cache Components. */}
      <Suspense fallback={null}>
        <NotificationToasts />
      </Suspense>
    </div>
  )
}
