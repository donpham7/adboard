"use server"

import { refresh } from "next/cache"

import { recordAudit } from "@/lib/audit"
import { canManageRules } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import {
  changedTerms,
  parseTermsForm,
  termsToForm,
  type TermsFormErrors,
  type TermsFormValues,
} from "@/lib/rules/product-terms-form"
import { PRODUCT_LABEL, type Product } from "@/lib/submissions/labels"
import { createClient } from "@/lib/supabase/server"

export type SaveTermsResult =
  | { ok: true; values: TermsFormValues }
  | { ok: false; error?: string; errors?: TermsFormErrors }

/**
 * Saves one product's terms. Writes with the person's own client, so the
 * database's access rules (compliance managers only) decide; then audits.
 */
export async function saveProductTerms(product: Product, input: TermsFormValues): Promise<SaveTermsResult> {
  const user = await getCurrentUser()
  if (!canManageRules(user.role)) return { ok: false, error: "Only compliance managers can change product terms." }
  if (!Object.hasOwn(PRODUCT_LABEL, product)) return { ok: false, error: "We don’t offer that product." }

  const supabase = await createClient()
  const { data: current } = await supabase
    .from("product_terms")
    .select("terms")
    .eq("product", product)
    .maybeSingle()
  if (!current) return { ok: false, error: "We couldn’t find these terms. Reload the page." }

  const parsed = parseTermsForm(product, input, current.terms)
  if (!parsed.ok) return { ok: false, errors: parsed.errors }

  const changes = changedTerms(current.terms, parsed.terms)
  if (!changes) return { ok: true, values: termsToForm(product, current.terms) }

  const { data: saved, error } = await supabase
    .from("product_terms")
    .update({ terms: parsed.terms })
    .eq("product", product)
    .select("terms")
    .maybeSingle()
  if (error || !saved) return { ok: false, error: "We couldn’t save these terms. Try again." }

  await recordAudit({
    action: "product_terms.updated",
    actorId: user.id,
    workspaceId: null,
    before: changes.before,
    after: changes.after,
    metadata: { product },
  })
  refresh()
  return { ok: true, values: termsToForm(product, saved.terms) }
}
