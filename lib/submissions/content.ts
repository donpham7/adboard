import type { ContentType } from "./labels"

/** The kinds of ad someone can send, in the order the New submission form offers them. */
export const CONTENT_CHOICES: { type: ContentType; label: string; hint: string }[] = [
  { type: "rich_text", label: "Write or paste copy", hint: "Type it here, or paste it from a doc." },
  { type: "url", label: "Web page", hint: "A landing page or article, by its web address." },
  { type: "email", label: "Email", hint: "Paste the email’s HTML, or upload an .eml file." },
  { type: "pdf", label: "PDF", hint: "A flyer, brochure or mailer." },
  { type: "image", label: "Image", hint: "A banner, social post or display ad." },
]

export function isContentType(value: unknown): value is ContentType {
  return typeof value === "string" && CONTENT_CHOICES.some((c) => c.type === value)
}

/** File types and size limits for PDF and image submissions. */
export const FILE_RULES = {
  pdf: { mimes: ["application/pdf"], accept: ".pdf,application/pdf", maxBytes: 25 * 1024 * 1024, tooBig: "PDFs can be up to 25 MB." },
  image: {
    mimes: ["image/png", "image/jpeg", "image/gif", "image/webp"],
    accept: ".png,.jpg,.jpeg,.gif,.webp,image/png,image/jpeg,image/gif,image/webp",
    // Claude reads images up to 5 MB.
    maxBytes: 5 * 1024 * 1024,
    tooBig: "Images can be up to 5 MB.",
  },
} as const

export type FileType = keyof typeof FILE_RULES

export function isFileType(type: ContentType): type is FileType {
  return type === "pdf" || type === "image"
}

/** What's wrong with a chosen file, in plain words, or null when it's fine. */
export function fileProblem(type: FileType, file: { type: string; size: number }): string | null {
  const rules = FILE_RULES[type]
  if (!(rules.mimes as readonly string[]).includes(file.type)) {
    return type === "pdf" ? "Choose a PDF file." : "Choose a PNG, JPG, GIF or WebP image."
  }
  if (file.size === 0) return "That file is empty."
  if (file.size > rules.maxBytes) return rules.tooBig
  return null
}

/** A file name that's safe in a storage path: letters, numbers, dots, dashes; keeps the extension. */
export function safeFileName(name: string): string {
  const trimmed = name.trim().replace(/\\/g, "/").split("/").pop() ?? ""
  const dot = trimmed.lastIndexOf(".")
  const base = (dot >= 0 ? trimmed.slice(0, dot) : trimmed)
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80)
  const ext = dot >= 0 ? trimmed.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) : ""
  return `${base || "file"}${ext ? `.${ext}` : ""}`
}

/** Where a draft's file lives: {workspace}/{submission}/draft/{file}. */
export function draftFilePath(workspaceId: string, submissionId: string, fileName: string) {
  return `${workspaceId}/${submissionId}/draft/${fileName}`
}

/** Pasted email HTML larger than this is refused. */
export const EMAIL_HTML_MAX = 500_000
export const EMAIL_SUBJECT_MAX = 300

/** "2.1 MB", "340 KB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
