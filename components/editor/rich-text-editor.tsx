"use client"

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react"
import {
  BoldIcon,
  Heading2Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  UnderlineIcon,
} from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { RichTextDoc } from "@/lib/rich-text/doc"
import { richTextExtensions } from "@/lib/rich-text/extensions"

import { FLAG_SELECT_EVENT, FlagHighlights, flagHighlightsKey, type Highlight } from "./flag-highlights"
import { cn } from "cn"

type Props = {
  content: RichTextDoc
  /** Called with the new document after every change. */
  onChange?: (doc: RichTextDoc) => void
  editable?: boolean
  /** Shown at the right end of the toolbar, e.g. "Saved". */
  status?: ReactNode
  label?: string
  /** Flagged words to highlight; they follow the text as it's edited. */
  highlights?: Highlight[]
  /** The selected flag, drawn stronger and scrolled into view. */
  activeId?: string | null
  onSelectHighlight?: (id: string) => void
  /**
   * Read-only mode: called with the selected range (editor positions, and where it is on
   * screen) when someone selects text, and with null when the selection goes away.
   */
  onSelectText?: (selection: TextSelection | null) => void
  /** Receives the editor once it's ready, for changes made from outside (e.g. using wording). */
  editorRef?: { current: Editor | null }
}

export type TextSelection = { from: number; to: number; rect: DOMRect }

/** The draft editor (design: Tiptap, toolbar B I U · H2 link list, "Saved" on the right). */
export function RichTextEditor({
  content,
  onChange,
  editable = true,
  status,
  label,
  highlights,
  activeId = null,
  onSelectHighlight,
  onSelectText,
  editorRef,
}: Props) {
  const editor = useEditor({
    extensions: [...richTextExtensions, FlagHighlights],
    content,
    editable,
    // Render on the client only, so server and browser HTML always match.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "rich-text min-h-80 px-8 py-6 focus-visible:outline-none",
        "aria-label": label ?? "Content",
        ...(editable ? { "aria-multiline": "true", role: "textbox" } : {}),
      },
    },
    onUpdate: ({ editor }) => onChange?.(editor.getJSON() as RichTextDoc),
  })

  useEffect(() => {
    if (!editorRef) return
    editorRef.current = editor
    return () => {
      editorRef.current = null
    }
  }, [editor, editorRef])

  useEffect(() => {
    if (!editor || !onSelectHighlight) return
    const dom = editor.view.dom
    const listener = (e: Event) => onSelectHighlight((e as CustomEvent<string>).detail)
    dom.addEventListener(FLAG_SELECT_EVENT, listener)
    return () => dom.removeEventListener(FLAG_SELECT_EVENT, listener)
  }, [editor, onSelectHighlight])

  useEffect(() => {
    if (!editor || !onSelectText) return
    const dom = editor.view.dom
    const read = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return onSelectText(null)
      const range = sel.getRangeAt(0)
      if (!dom.contains(range.startContainer) || !dom.contains(range.endContainer)) return onSelectText(null)
      try {
        const from = editor.view.posAtDOM(range.startContainer, range.startOffset)
        const to = editor.view.posAtDOM(range.endContainer, range.endOffset)
        onSelectText(to > from ? { from, to, rect: range.getBoundingClientRect() } : null)
      } catch {
        onSelectText(null)
      }
    }
    const clearIfEmpty = () => {
      if (window.getSelection()?.isCollapsed) onSelectText(null)
    }
    dom.addEventListener("mouseup", read)
    dom.addEventListener("keyup", read)
    document.addEventListener("selectionchange", clearIfEmpty)
    return () => {
      dom.removeEventListener("mouseup", read)
      dom.removeEventListener("keyup", read)
      document.removeEventListener("selectionchange", clearIfEmpty)
    }
  }, [editor, onSelectText])

  useEffect(() => {
    if (!editor || !highlights) return
    editor.view.dispatch(editor.state.tr.setMeta(flagHighlightsKey, { highlights }))
  }, [editor, highlights])

  useEffect(() => {
    if (!editor) return
    editor.view.dispatch(editor.state.tr.setMeta(flagHighlightsKey, { activeId }))
    if (activeId) {
      editor.view.dom
        .querySelector(`[data-flag="${CSS.escape(activeId)}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" })
    }
  }, [editor, activeId])

  return (
    <div className="rounded-lg border bg-card">
      {editable ? (
        <div className="flex h-10 items-center gap-0.5 border-b px-2">
          {editor ? <Toolbar editor={editor} /> : null}
          <div className="ml-auto pr-1 text-xs text-muted-foreground" aria-live="polite">
            {status}
          </div>
        </div>
      ) : null}
      {editor ? (
        <EditorContent editor={editor} />
      ) : (
        <div className="min-h-80 px-8 py-6 text-muted-foreground">Loading…</div>
      )}
    </div>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      heading: editor.isActive("heading", { level: 2 }),
      link: editor.isActive("link"),
      bullets: editor.isActive("bulletList"),
      numbers: editor.isActive("orderedList"),
    }),
  })

  return (
    <>
      <ToolButton
        label="Bold"
        shortcut="⌘B"
        active={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon />
      </ToolButton>
      <ToolButton
        label="Italic"
        shortcut="⌘I"
        active={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon />
      </ToolButton>
      <ToolButton
        label="Underline"
        shortcut="⌘U"
        active={state.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon />
      </ToolButton>
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
      <ToolButton
        label="Heading"
        active={state.heading}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2Icon />
      </ToolButton>
      <LinkButton editor={editor} active={state.link} />
      <ToolButton
        label="Bulleted list"
        active={state.bullets}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon />
      </ToolButton>
      <ToolButton
        label="Numbered list"
        active={state.numbers}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon />
      </ToolButton>
    </>
  )
}

function ToolButton({
  label,
  shortcut,
  active,
  onClick,
  children,
}: {
  label: string
  shortcut?: string
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClick}
            className={cn(active && "bg-muted text-foreground")}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut ? <span className="ml-2 text-muted-foreground">{shortcut}</span> : null}
      </TooltipContent>
    </Tooltip>
  )
}

function LinkButton({ editor, active }: { editor: Editor; active: boolean }) {
  const [open, setOpen] = useState(false)
  const [href, setHref] = useState("")

  function apply() {
    const value = href.trim()
    const chain = editor.chain().focus().extendMarkRange("link")
    if (!value) chain.unsetLink().run()
    else chain.setLink({ href: /^[a-z]+:/i.test(value) ? value : `https://${value}` }).run()
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setHref((editor.getAttributes("link").href as string | undefined) ?? "")
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Link"
            aria-pressed={active}
            onMouseDown={(e) => e.preventDefault()}
            className={cn(active && "bg-muted text-foreground")}
          />
        }
      >
        <LinkIcon />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            apply()
          }}
        >
          <label htmlFor="link-href" className="font-medium">
            Link to
          </label>
          <Input
            id="link-href"
            value={href}
            onChange={(e) => setHref(e.target.value)}
            placeholder="clearpath.com/rates"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            {active ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  editor.chain().focus().extendMarkRange("link").unsetLink().run()
                  setOpen(false)
                }}
              >
                Remove link
              </Button>
            ) : null}
            <Button type="submit" size="sm" variant="primary">
              Apply
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
