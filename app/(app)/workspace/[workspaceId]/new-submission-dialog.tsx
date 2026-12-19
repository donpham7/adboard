"use client"

import { PlusIcon } from "lucide-react"
import { useActionState, useState } from "react"

import { Banner } from "@/components/common/banner"
import { Field, describedBy } from "@/components/common/field"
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
import {
  CHANNELS,
  CHANNEL_LABEL,
  PRODUCTS,
  PRODUCT_LABEL,
  TITLE_MAX,
} from "@/lib/submissions/labels"

import { createSubmission, type NewSubmissionState } from "../../submissions/actions"

/** Design: "New submission" is the workspace page's one primary button; the modal creates a draft. */
export function NewSubmissionDialog({
  workspaceId,
  workspaceName,
}: {
  workspaceId: string
  workspaceName: string
}) {
  const [open, setOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setFormKey((k) => k + 1)
      }}
    >
      <DialogTrigger render={<Button variant="primary" />}>
        <PlusIcon />
        New submission
      </DialogTrigger>
      <DialogContent className="sm:max-w-[640px]">
        <NewSubmissionForm key={formKey} workspaceId={workspaceId} workspaceName={workspaceName} />
      </DialogContent>
    </Dialog>
  )
}

function NewSubmissionForm({
  workspaceId,
  workspaceName,
}: {
  workspaceId: string
  workspaceName: string
}) {
  const [state, formAction, pending] = useActionState<NewSubmissionState, FormData>(
    createSubmission,
    {},
  )
  const errors = state.fieldErrors ?? {}

  return (
    <form action={formAction} className="contents" noValidate>
      <DialogHeader>
        <DialogTitle>New submission</DialogTitle>
        <DialogDescription>
          This creates a draft in {workspaceName}. Nothing goes to compliance until you send it.
        </DialogDescription>
      </DialogHeader>

      {state.error ? <Banner tone="danger" title={state.error} /> : null}
      <input type="hidden" name="workspaceId" value={workspaceId} />

      <Field
        label="Title"
        htmlFor="new-title"
        hint="Reviewers see this in their queue."
        error={errors.title}
      >
        <Input
          id="new-title"
          name="title"
          maxLength={TITLE_MAX}
          autoComplete="off"
          placeholder="Spring personal loan email"
          defaultValue={state.values?.title}
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={describedBy("new-title", {
            error: errors.title,
            hint: "Reviewers see this in their queue.",
          })}
          autoFocus
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Product" htmlFor="new-product" error={errors.product}>
          <NativeSelect
            id="new-product"
            name="product"
            defaultValue={state.values?.product ?? ""}
            aria-invalid={errors.product ? true : undefined}
            aria-describedby={describedBy("new-product", { error: errors.product })}
          >
            <option value="" disabled>
              Choose a product
            </option>
            {PRODUCTS.map((p) => (
              <option key={p} value={p}>
                {PRODUCT_LABEL[p]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Where it will run" htmlFor="new-channel" error={errors.channel}>
          <NativeSelect
            id="new-channel"
            name="channel"
            defaultValue={state.values?.channel ?? ""}
            aria-invalid={errors.channel ? true : undefined}
            aria-describedby={describedBy("new-channel", { error: errors.channel })}
          >
            <option value="" disabled>
              Choose a channel
            </option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <p className="text-muted-foreground">
        You’ll write or paste the copy on the next screen. It saves as you go.
      </p>

      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Creating draft…" : "Create draft"}
        </Button>
      </DialogFooter>
    </form>
  )
}
