import { SearchXIcon } from "lucide-react"
import Link from "next/link"

import { EmptyState } from "@/components/common/empty-state"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <EmptyState
      className="pt-32"
      icon={SearchXIcon}
      title="This page isn’t here"
      description="It may have moved, or you may not have access to it."
      action={
        <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
          Go to your home page
        </Button>
      }
    />
  )
}
