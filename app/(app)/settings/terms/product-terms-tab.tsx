import { termsToForm } from "@/lib/rules/product-terms-form"
import { PRODUCT_LABEL, type Product } from "@/lib/submissions/labels"
import { createClient } from "@/lib/supabase/server"

import { ProductTermsForm } from "./product-terms-form"

const PRODUCTS = Object.keys(PRODUCT_LABEL) as Product[]

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" })

/** Product terms tab (compliance managers): what ClearPath actually offers, per product. */
export async function ProductTermsTab() {
  const supabase = await createClient()
  const { data: rows } = await supabase
    .from("product_terms")
    .select("product, terms, updated_by, updated_at, profiles!product_terms_updated_by_fkey(full_name, email)")

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        What ClearPath offers for each product. Rules flag any rate or amount outside these.
      </p>
      {PRODUCTS.map((product) => {
        const row = rows?.find((r) => r.product === product)
        if (!row) return null
        const editor = row.updated_by ? row.profiles?.full_name || row.profiles?.email : null
        return (
          <ProductTermsForm
            key={product}
            product={product}
            initial={termsToForm(product, row.terms)}
            lastChanged={
              editor
                ? {
                    by: editor,
                    at: row.updated_at,
                    label: dateFormat.format(new Date(row.updated_at)),
                    title: new Date(row.updated_at).toLocaleString("en-US"),
                  }
                : null
            }
          />
        )
      })}
    </div>
  )
}
