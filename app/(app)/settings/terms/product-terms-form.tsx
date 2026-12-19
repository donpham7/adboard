"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { Field, describedBy } from "@/components/common/field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  TERMS_FIELDS,
  fieldsFor,
  type TermsField,
  type TermsFormErrors,
  type TermsFormValues,
} from "@/lib/rules/product-terms-form"
import { PRODUCT_LABEL, type Product } from "@/lib/submissions/labels"

import { saveProductTerms } from "./terms-actions"

/** One product's terms: its fields and a Save button that wakes up once something changes. */
export function ProductTermsForm({
  product,
  initial,
  lastChanged,
}: {
  product: Product
  initial: TermsFormValues
  lastChanged: { by: string; at: string; label: string; title: string } | null
}) {
  const [baseline, setBaseline] = useState(initial)
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<TermsFormErrors>({})
  const [pending, startTransition] = useTransition()

  const changed = fieldsFor(product).some((key) => (values[key] ?? "").trim() !== (baseline[key] ?? "").trim())
  const label = PRODUCT_LABEL[product]

  function set(key: TermsField, value: string) {
    setValues((v) => ({ ...v, [key]: value }))
    // A min/max pair shares one error (shown on the max), so editing either side clears it.
    const pair = key.replace(/(Min|Max)$/, "")
    const keys = pair === key ? [key] : [`${pair}Min`, `${pair}Max`]
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))))
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await saveProductTerms(product, values)
      if (result.ok) {
        setBaseline(result.values)
        setValues(result.values)
        setErrors({})
        toast.success(`${label} terms saved`)
        return
      }
      setErrors(result.errors ?? {})
      if (result.error) toast.error(result.error)
    })
  }

  return (
    <Card>
      <form onSubmit={save} noValidate className="contents">
        <CardHeader>
          <CardTitle className="text-[15px] leading-[22px] font-semibold">{label}</CardTitle>
          {lastChanged ? (
            <CardDescription className="text-xs">
              Last changed by {lastChanged.by},{" "}
              <time dateTime={lastChanged.at} title={lastChanged.title}>
                {lastChanged.label}
              </time>
            </CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {TERMS_FIELDS[product].map((row) => (
            <div key={row.map((f) => f.key).join()} className="grid gap-4 sm:grid-cols-2">
              {row.map((field) => {
                const id = `${product}-${field.key}`
                const error = errors[field.key]
                return (
                  <Field key={field.key} label={field.label} htmlFor={id} hint={field.hint} error={error}>
                    <Input
                      id={id}
                      inputMode={field.key === "nmlsId" ? "numeric" : "decimal"}
                      autoComplete="off"
                      className="tabular-nums"
                      value={values[field.key] ?? ""}
                      onChange={(e) => set(field.key, e.target.value)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={describedBy(id, { error, hint: field.hint })}
                    />
                  </Field>
                )
              })}
            </div>
          ))}
        </CardContent>
        <CardFooter className="justify-end gap-2">
          {changed ? (
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setValues(baseline)
                setErrors({})
              }}
            >
              Undo changes
            </Button>
          ) : null}
          <Button type="submit" variant="primary" disabled={!changed || pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
