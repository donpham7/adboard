"use client"

import { useMemo, useState, type ReactNode } from "react"

import { RichTextEditor } from "@/components/editor/rich-text-editor"
import { FlagsPanel } from "@/components/submissions/flags-panel"
import { flagsToHighlights, type FlagView } from "@/lib/checks/flag-view"
import type { RichTextDoc, TextSegment } from "@/lib/rich-text/doc"

/**
 * A sent version, read-only: the copy with its flagged words highlighted, and the flags
 * panel. Selecting a flag or a highlight selects the other.
 */
export function VersionView({
  doc,
  segments,
  flags,
  above,
  panelStatus,
  empty,
}: {
  doc: RichTextDoc
  segments: TextSegment[]
  flags: FlagView[]
  /** Shown above the copy: who sent it, the note. */
  above: ReactNode
  panelStatus?: ReactNode
  empty: ReactNode
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const highlights = useMemo(() => flagsToHighlights(flags, segments), [flags, segments])

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-w-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto flex max-w-[var(--content-measure)] flex-col gap-4">
          {above}
          <RichTextEditor
            content={doc}
            editable={false}
            highlights={highlights}
            activeId={selectedId}
            onSelectHighlight={setSelectedId}
          />
        </div>
      </div>
      <FlagsPanel
        flags={flags}
        selectedId={selectedId}
        onSelect={setSelectedId}
        status={panelStatus}
        empty={empty}
      />
    </div>
  )
}
