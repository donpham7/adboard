import { ExternalLinkIcon } from "lucide-react"

import { formatBytes } from "@/lib/submissions/content"
import type { ContentType } from "@/lib/submissions/labels"

/**
 * What was sent, above the words we checked: the web page's address, the email as designed,
 * or the PDF or image itself (through a short-lived private link).
 */
export function SourceOriginal({
  type,
  sourceUrl,
  emailSubject,
  emailHtml,
  fileName,
  fileSize,
  fileUrl,
}: {
  type: ContentType
  sourceUrl: string | null
  emailSubject: string | null
  emailHtml: string | null
  fileName: string | null
  fileSize: number | null
  fileUrl: string | null
}) {
  if (type === "rich_text") return null

  if (type === "url") {
    return (
      <div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
        <p className="text-xs text-muted-foreground">Web page · the text below was read from it when this version was sent</p>
        {sourceUrl ? (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 self-start text-[14px] break-all underline underline-offset-3"
          >
            {sourceUrl}
            <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden />
          </a>
        ) : null}
      </div>
    )
  }

  if (type === "email") {
    return (
      <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3">
        <p className="text-xs text-muted-foreground">Email · the text below is the subject line, then the message</p>
        <p className="text-[14px]">
          <span className="text-muted-foreground">Subject: </span>
          {emailSubject || <span className="text-muted-foreground">(no subject)</span>}
        </p>
        {emailHtml ? (
          <details className="group">
            <summary className="cursor-pointer text-[13px] underline underline-offset-3 select-none">
              <span className="group-open:hidden">Show the email as designed</span>
              <span className="hidden group-open:inline">Hide the email</span>
            </summary>
            {/* A sandbox: no scripts, no forms, links don't navigate. */}
            <iframe title="The email as designed" sandbox="" srcDoc={emailHtml} className="mt-2 h-[480px] w-full rounded-md border bg-white" />
          </details>
        ) : null}
      </div>
    )
  }

  const noun = type === "pdf" ? "PDF" : "image"
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">
        {type === "pdf" ? "PDF" : "Image"} · the text below was read from it
      </p>
      <p className="text-[14px]">
        {fileName}
        {fileSize ? <span className="text-muted-foreground"> · {formatBytes(fileSize)}</span> : null}
        {fileUrl ? (
          <>
            {" · "}
            <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-3">
              Open the {noun}
            </a>
          </>
        ) : null}
      </p>
      {type === "image" && fileUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private, short-lived link to the file
        <img src={fileUrl} alt={`The ad: ${fileName ?? "image"}`} className="max-h-[480px] self-start rounded-md border object-contain" />
      ) : null}
    </div>
  )
}
