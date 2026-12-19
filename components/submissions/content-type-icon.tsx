import { FileTextIcon, GlobeIcon, ImageIcon, MailIcon, TypeIcon, type LucideProps } from "lucide-react"

import type { ContentType } from "@/lib/submissions/labels"

const ICONS: Record<ContentType, typeof TypeIcon> = {
  rich_text: TypeIcon,
  url: GlobeIcon,
  email: MailIcon,
  pdf: FileTextIcon,
  image: ImageIcon,
}

/** A small picture of what kind of ad this is: written copy, a web page, an email, a PDF or an image. */
export function ContentTypeIcon({ type, ...props }: { type: ContentType } & LucideProps) {
  const Icon = ICONS[type] ?? TypeIcon
  return <Icon aria-hidden {...props} />
}
