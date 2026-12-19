import { Extension } from "@tiptap/core"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

import type { Highlight } from "@/lib/checks/flag-view"

export type { Highlight }

type State = { highlights: Highlight[]; activeId: string | null; set: DecorationSet }
type Meta = { highlights?: Highlight[]; activeId?: string | null }

export const flagHighlightsKey = new PluginKey<State>("flagHighlights")

function build(doc: Parameters<typeof DecorationSet.create>[0], highlights: Highlight[], activeId: string | null) {
  const size = doc.content.size
  const decorations = highlights
    .filter((h) => h.from >= 0 && h.to <= size && h.from < h.to)
    .flatMap((h) => {
      const active = h.id === activeId
      const marker = document.createElement("sup")
      marker.className = "flag-marker"
      marker.dataset.severity = h.severity
      if (active) marker.dataset.active = "true"
      if (h.closed) marker.dataset.closed = "true"
      marker.textContent = String(h.number)
      marker.setAttribute("aria-hidden", "true")
      return [
        Decoration.inline(
          h.from,
          h.to,
          {
            class: "flag-highlight",
            "data-severity": h.severity,
            "data-flag": h.id,
            ...(active ? { "data-active": "true" } : {}),
            ...(h.closed ? { "data-closed": "true" } : {}),
          },
          { flagId: h.id },
        ),
        Decoration.widget(h.to, marker, { side: 1, key: `${h.id}-${h.number}-${h.severity}-${active}-${Boolean(h.closed)}`, flagId: h.id }),
      ]
    })
  return DecorationSet.create(doc, decorations)
}

/** Fired on the editor's element when a highlight is clicked; `detail` is the flag id. */
export const FLAG_SELECT_EVENT = "flag-select"

/**
 * Highlights flagged words. Set or update them with a `flagHighlightsKey` transaction meta;
 * they follow the text as it's edited. Clicking one fires FLAG_SELECT_EVENT.
 */
export const FlagHighlights = Extension.create({
  name: "flagHighlights",

  addProseMirrorPlugins() {
    return [
      new Plugin<State>({
        key: flagHighlightsKey,
        state: {
          init: (_, { doc }) => ({ highlights: [], activeId: null, set: DecorationSet.create(doc, []) }),
          apply(tr, value, _old, newState) {
            const meta = tr.getMeta(flagHighlightsKey) as Meta | undefined
            if (meta) {
              const highlights = meta.highlights ?? value.highlights
              const activeId = meta.activeId !== undefined ? meta.activeId : value.activeId
              return { highlights, activeId, set: build(newState.doc, highlights, activeId) }
            }
            if (!tr.docChanged) return value
            // Keep highlights on the same words while the text is edited.
            const set = value.set.map(tr.mapping, tr.doc)
            const highlights = value.highlights.flatMap((h) => {
              const from = tr.mapping.map(h.from, 1)
              const to = tr.mapping.map(h.to, -1)
              return from < to ? [{ ...h, from, to }] : []
            })
            return { ...value, highlights, set }
          },
        },
        props: {
          decorations: (state) => flagHighlightsKey.getState(state)?.set,
          handleClick(view, pos) {
            const found = flagHighlightsKey.getState(view.state)?.set.find(pos, pos)
            const id = found?.find((d) => d.spec.flagId)?.spec.flagId as string | undefined
            if (id) view.dom.dispatchEvent(new CustomEvent(FLAG_SELECT_EVENT, { detail: id }))
            return false
          },
        },
      }),
    ]
  },
})
