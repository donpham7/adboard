import { Building2Icon } from "lucide-react"
import type { Metadata } from "next"

import { EmptyState } from "@/components/common/empty-state"

export const metadata: Metadata = { title: "No workspace" }

export default function NoWorkspacePage() {
  return (
    <EmptyState
      className="pt-32"
      icon={Building2Icon}
      title="You’re not in a workspace yet"
      description="Ask your ClearPath contact to add you to your company’s workspace."
    />
  )
}
