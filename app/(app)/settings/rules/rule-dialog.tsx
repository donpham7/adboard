"use client"

import { useState, useTransition, type ReactElement } from "react"
import { toast } from "sonner"

import { Banner } from "@/components/common/banner"
import { describedBy, Field } from "@/components/common/field"
import { NativeSelect } from "@/components/common/native-select"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  EDITABLE_KINDS,
  KIND_LABEL,
  SEVERITY_LABEL,
  WORKSPACE_KIND_LABEL,
  emptyDraft,
  linesToList,
  usesWords,
  type EditableKind,
  type RuleDraft,
  type RuleErrors,
} from "@/lib/rules/form"
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/submissions/labels"

import { createRule, updateRule } from "./rules-actions"

const KIND_HINT: Record<EditableKind, string> = {
  banned_phrase: "Flags the ad when any of these words appear.",
  required_phrase: "Flags the ad when none of these words appear.",
  ai: "Describe the problem in plain words. The AI looks for it in every ad this rule applies to.",
}

/** What the form edits: the draft, with the word list kept as typed until saving. */
type FormState = Omit<RuleDraft, "phrases"> & { phrasesText: string }

function toForm(draft: RuleDraft): FormState {
  const { phrases, ...rest } = draft
  return { ...rest, phrasesText: phrases.join("\n") }
}

function toDraft(form: FormState): RuleDraft {
  const { phrasesText, ...rest } = form
  return { ...rest, phrases: linesToList(phrasesText) }
}

function toggle<T>(list: T[], value: T, on: boolean) {
  return on ? [...list, value] : list.filter((v) => v !== value)
}

function Checks<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string
  options: Record<T, string>
  value: T[]
  onChange: (next: T[]) => void
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[13px] leading-[18px] font-medium">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {(Object.keys(options) as T[]).map((key) => (
          <label
            key={key}
            className="flex cursor-pointer items-center gap-2 text-[13px]"
          >
            <input
              type="checkbox"
              className="size-3.5 accent-primary"
              checked={value.includes(key)}
              onChange={(e) => onChange(toggle(value, key, e.target.checked))}
            />
            {options[key]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Add or edit a rule. `ruleId` set = edit that rule; otherwise add a new one, starting from
 * `initial` (e.g. a suggested rule). `trigger` is the button that opens it.
 */
export function RuleDialog({
  trigger,
  initial,
  ruleId,
  fixedKind = false,
}: {
  trigger: ReactElement
  initial?: Partial<RuleDraft>
  ruleId?: string
  /** For edits of fixed kinds: only the name, wording, severity and where it applies can change. */
  fixedKind?: boolean
}) {
  const start = () => toForm({ ...emptyDraft(), ...initial })
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<FormState>(start)
  const [errors, setErrors] = useState<RuleErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [showScope, setShowScope] = useState(false)
  const [pending, startTransition] = useTransition()

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const editing = Boolean(ruleId)
  const words = !fixedKind && usesWords(form.kind)
  const ai = !fixedKind && form.kind === "ai"
  const scoped =
    form.products.length + form.channels.length + form.workspaceKinds.length > 0
  const fromSuggestion = form.sourceFlagIds.length > 0

  function submit() {
    setError(null)
    startTransition(async () => {
      const draft = toDraft(form)
      const result = ruleId
        ? await updateRule(ruleId, draft)
        : await createRule(draft)
      if (result.ok) {
        setOpen(false)
        toast.success(
          editing ? "Rule saved" : "Rule added. New checks use it from now on."
        )
        return
      }
      setErrors(result.errors ?? {})
      if (result.error) setError(result.error)
      else if (result.errors) setError("Check the highlighted fields.")
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setForm(start())
          setErrors({})
          setError(null)
          setShowScope(false)
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-[600px]">
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <DialogHeader>
            <DialogTitle>{editing ? "Edit rule" : "Add rule"}</DialogTitle>
            <DialogDescription>
              {fromSuggestion
                ? `Made from ${form.sourceFlagIds.length === 1 ? "a flag" : `${form.sourceFlagIds.length} flags`} reviewers added. ${ai ? "Name it and say what the AI should look for." : "Name it and check the words."}`
                : editing
                  ? "Changes apply to checks from now on. Flags already found keep their wording."
                  : "New checks use the rule as soon as you add it."}
            </DialogDescription>
          </DialogHeader>
          {error ? <Banner tone="danger" title={error} /> : null}

          <div className="-mx-5 flex max-h-[min(62vh,640px)] flex-col gap-4 overflow-y-auto px-5 py-0.5">
            <Field label="Name" htmlFor="rule-title" error={errors.title}>
              <Input
                id="rule-title"
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="e.g. Promises no credit check"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={describedBy("rule-title", {
                  error: errors.title,
                })}
                autoFocus
              />
            </Field>

            {fixedKind || editing ? null : (
              <Field
                label="What it checks"
                htmlFor="rule-kind"
                hint={KIND_HINT[form.kind]}
                error={errors.kind}
              >
                <NativeSelect
                  id="rule-kind"
                  value={form.kind}
                  onChange={(e) => set("kind", e.target.value as EditableKind)}
                >
                  {EDITABLE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}

            {words ? (
              <Field
                label={
                  form.kind === "banned_phrase"
                    ? "Words not allowed"
                    : "Words required"
                }
                htmlFor="rule-phrases"
                hint={
                  form.kind === "banned_phrase"
                    ? "One per line."
                    : "One per line. Any one counts."
                }
                error={errors.phrases}
              >
                <Textarea
                  id="rule-phrases"
                  rows={3}
                  value={form.phrasesText}
                  onChange={(e) => set("phrasesText", e.target.value)}
                  placeholder={
                    form.kind === "banned_phrase"
                      ? "no credit check\nguaranteed approval"
                      : "NMLS"
                  }
                  aria-invalid={Boolean(errors.phrases)}
                  aria-describedby={describedBy("rule-phrases", {
                    error: errors.phrases,
                    hint: true,
                  })}
                />
              </Field>
            ) : null}

            <Field
              label={ai ? "What to look for" : "Explanation on the flag"}
              htmlFor="rule-description"
              hint={
                ai
                  ? "The AI reads this to decide what to flag, and writes its own explanation on each flag."
                  : "Reviewers and writers see this when the rule flags an ad."
              }
              error={errors.description}
            >
              <Textarea
                id="rule-description"
                rows={ai ? 3 : 2}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder={
                  ai
                    ? "e.g. Says or hints that everyone is approved, whatever their credit."
                    : undefined
                }
                aria-invalid={Boolean(errors.description)}
                aria-describedby={describedBy("rule-description", {
                  error: errors.description,
                  hint: true,
                })}
              />
            </Field>
            <Field
              label="Suggested wording"
              htmlFor="rule-fix"
              optional
              error={errors.suggestedFix}
            >
              <Textarea
                id="rule-fix"
                rows={2}
                value={form.suggestedFix}
                onChange={(e) => set("suggestedFix", e.target.value)}
                aria-invalid={Boolean(errors.suggestedFix)}
              />
            </Field>

            <div className="grid grid-cols-[1fr_1fr_120px] gap-3">
              <Field
                label="Regulation"
                htmlFor="rule-regulation"
                error={errors.regulation}
              >
                <Input
                  id="rule-regulation"
                  value={form.regulation}
                  onChange={(e) => set("regulation", e.target.value)}
                  placeholder="e.g. Reg Z"
                  aria-invalid={Boolean(errors.regulation)}
                  aria-describedby={describedBy("rule-regulation", {
                    error: errors.regulation,
                  })}
                />
              </Field>
              <Field
                label="Citation"
                htmlFor="rule-citation"
                optional
                error={errors.citation}
              >
                <Input
                  id="rule-citation"
                  value={form.citation}
                  onChange={(e) => set("citation", e.target.value)}
                  placeholder="e.g. 12 CFR 1026.24"
                />
              </Field>
              <Field
                label="How serious"
                htmlFor="rule-severity"
                error={errors.severity}
              >
                <NativeSelect
                  id="rule-severity"
                  value={form.severity}
                  onChange={(e) =>
                    set("severity", e.target.value as FormState["severity"])
                  }
                >
                  {(Object.keys(SEVERITY_LABEL) as FormState["severity"][]).map(
                    (s) => (
                      <option key={s} value={s}>
                        {SEVERITY_LABEL[s]}
                      </option>
                    )
                  )}
                </NativeSelect>
              </Field>
            </div>

            {showScope || scoped ? (
              <div className="flex flex-col gap-3 rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Leave a group empty to apply it to all of them.
                </p>
                <Checks
                  legend="Products"
                  options={PRODUCT_LABEL}
                  value={form.products}
                  onChange={(v) => set("products", v)}
                />
                <Checks
                  legend="Channels"
                  options={CHANNEL_LABEL}
                  value={form.channels}
                  onChange={(v) => set("channels", v)}
                />
                <Checks
                  legend="Ads from"
                  options={WORKSPACE_KIND_LABEL}
                  value={form.workspaceKinds}
                  onChange={(v) => set("workspaceKinds", v)}
                />
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                Applies to every ad.{" "}
                <button
                  type="button"
                  className="text-foreground underline"
                  onClick={() => setShowScope(true)}
                >
                  Limit where it applies
                </button>
              </p>
            )}
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="ghost" type="button" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : editing ? "Save rule" : "Add rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
