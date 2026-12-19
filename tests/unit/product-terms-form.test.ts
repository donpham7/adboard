import { describe, expect, it } from "vitest"

import {
  changedTerms,
  fieldsFor,
  parseTermsForm,
  termsToForm,
  type TermsFormValues,
} from "@/lib/rules/product-terms-form"

// The starter terms from the rules migration.
const PERSONAL_LOAN = {
  apr_ranges: [{ min: 7.99, max: 35.99 }],
  amount: { min: 1000, max: 50000 },
  term_months: { min: 24, max: 60 },
  origination_fee_pct: { min: 0, max: 8 },
}
const CREDIT_CARD = {
  apr_ranges: [{ min: 0, max: 0, label: "intro" }, { min: 19.99, max: 29.99 }],
  intro_months: 15,
  annual_fee: 0,
}
const MORTGAGE = {
  apr_ranges: [{ min: 5.25, max: 8.75 }],
  amount: { min: 75000, max: 1500000 },
  nmls_id: "2045871",
}

function errorsFor(result: ReturnType<typeof parseTermsForm>) {
  if (result.ok) throw new Error("expected errors")
  return result.errors
}

describe("product terms form", () => {
  it("shows a personal loan's terms in plain fields, amounts with commas", () => {
    expect(termsToForm("personal_loan", PERSONAL_LOAN)).toEqual({
      aprMin: "7.99",
      aprMax: "35.99",
      amountMin: "1,000",
      amountMax: "50,000",
      termMin: "24",
      termMax: "60",
      feeMin: "0",
      feeMax: "8",
    })
  })

  it("shows only the fields each product has", () => {
    expect(Object.keys(termsToForm("credit_card", CREDIT_CARD)).sort()).toEqual(
      [...fieldsFor("credit_card")].sort()
    )
    expect(Object.keys(termsToForm("mortgage_prequal", MORTGAGE)).sort()).toEqual(
      [...fieldsFor("mortgage_prequal")].sort()
    )
  })

  it.each([
    ["personal_loan", PERSONAL_LOAN],
    ["credit_card", CREDIT_CARD],
    ["mortgage_prequal", MORTGAGE],
  ] as const)("saves %s unchanged when nothing is edited", (product, terms) => {
    const result = parseTermsForm(product, termsToForm(product, terms), terms)
    expect(result).toEqual({ ok: true, terms })
    expect(changedTerms(terms, result.ok ? result.terms : null)).toBeNull()
  })

  it("saves edits, reading $, % and commas the way people type them", () => {
    const values = { ...termsToForm("personal_loan", PERSONAL_LOAN), aprMax: "29.99%", amountMax: "$40,000" }
    const result = parseTermsForm("personal_loan", values, PERSONAL_LOAN)
    expect(result).toEqual({
      ok: true,
      terms: { ...PERSONAL_LOAN, apr_ranges: [{ min: 7.99, max: 29.99 }], amount: { min: 1000, max: 40000 } },
    })
  })

  it("keeps the card's intro rate separate from its ongoing rates", () => {
    const values = { ...termsToForm("credit_card", CREDIT_CARD), introApr: "1.99", aprMin: "18.99" }
    const result = parseTermsForm("credit_card", values, CREDIT_CARD)
    expect(result.ok && result.terms.apr_ranges).toEqual([
      { min: 1.99, max: 1.99, label: "intro" },
      { min: 18.99, max: 29.99 },
    ])
  })

  it("keeps settings the form doesn't show, and extra APR ranges, untouched", () => {
    const saved = {
      ...MORTGAGE,
      apr_ranges: [{ min: 5.25, max: 8.75, note: "30-year fixed" }, { min: 4.5, max: 6 }],
      amount: { min: 75000, max: 1500000, currency: "USD" },
      states: ["CA", "TX"],
    }
    const values = { ...termsToForm("mortgage_prequal", saved), aprMax: "9" }
    const result = parseTermsForm("mortgage_prequal", values, saved)
    expect(result).toEqual({
      ok: true,
      terms: {
        ...saved,
        apr_ranges: [{ min: 5.25, max: 9, note: "30-year fixed" }, { min: 4.5, max: 6 }],
      },
    })
  })

  it("fills in terms that were never set", () => {
    const values: TermsFormValues = {
      introApr: "0",
      introMonths: "12",
      aprMin: "20",
      aprMax: "28",
      annualFee: "95",
    }
    expect(parseTermsForm("credit_card", values, {})).toEqual({
      ok: true,
      terms: {
        apr_ranges: [{ min: 0, max: 0, label: "intro" }, { min: 20, max: 28 }],
        intro_months: 12,
        annual_fee: 95,
      },
    })
    expect(termsToForm("personal_loan", null).aprMin).toBe("")
  })

  describe("refuses", () => {
    const loan = (edit: TermsFormValues) =>
      errorsFor(parseTermsForm("personal_loan", { ...termsToForm("personal_loan", PERSONAL_LOAN), ...edit }, PERSONAL_LOAN))

    it("an empty field", () => {
      expect(loan({ aprMin: " " }).aprMin).toBe("Enter a number.")
    })

    it("something that isn't a number", () => {
      expect(loan({ amountMax: "fifty thousand" }).amountMax).toMatch(/Enter a number/)
    })

    it("a negative number", () => {
      expect(loan({ feeMin: "-1" }).feeMin).toMatch(/below 0/)
    })

    it("a lowest value above the highest, on the highest field", () => {
      expect(loan({ aprMin: "36", aprMax: "30" })).toEqual({ aprMax: "Can’t be lower than the lowest APR." })
      expect(loan({ amountMin: "60,000" }).amountMax).toMatch(/smallest loan/)
      expect(loan({ termMin: "72" }).termMax).toMatch(/shortest term/)
    })

    it("an APR over 100%", () => {
      expect(loan({ aprMax: "120" }).aprMax).toMatch(/over 100%/)
    })

    it("more than two decimal places on a rate", () => {
      expect(loan({ aprMin: "7.999" }).aprMin).toMatch(/two decimal places/)
    })

    it("a loan amount of zero, in cents, or absurdly large", () => {
      expect(loan({ amountMin: "0" }).amountMin).toMatch(/more than 0/)
      expect(loan({ amountMin: "1000.50" }).amountMin).toMatch(/whole number/)
      expect(loan({ amountMax: "500,000,000" }).amountMax).toMatch(/more than any loan/)
    })

    it("a repayment term that isn't whole months", () => {
      expect(loan({ termMax: "60.5" }).termMax).toMatch(/whole number/)
    })

    it("an intro period over five years", () => {
      const values = { ...termsToForm("credit_card", CREDIT_CARD), introMonths: "72" }
      expect(errorsFor(parseTermsForm("credit_card", values, CREDIT_CARD)).introMonths).toMatch(/60 months/)
    })

    it("an NMLS ID that's empty or has letters", () => {
      const mortgage = (nmlsId: string) =>
        errorsFor(
          parseTermsForm("mortgage_prequal", { ...termsToForm("mortgage_prequal", MORTGAGE), nmlsId }, MORTGAGE)
        ).nmlsId
      expect(mortgage("")).toBe("Enter the NMLS ID.")
      expect(mortgage("NMLS-2045871")).toBe("Use digits only.")
    })

    it("everything wrong at once, so every field shows its problem", () => {
      expect(Object.keys(loan({ aprMin: "x", amountMin: "", feeMax: "200" })).sort()).toEqual([
        "amountMin",
        "aprMin",
        "feeMax",
      ])
    })
  })

  it("lists only the changed settings for the audit log", () => {
    const after = { ...PERSONAL_LOAN, amount: { max: 40000, min: 1000 }, term_months: { min: 24, max: 60 } }
    expect(changedTerms(PERSONAL_LOAN, after)).toEqual({
      before: { amount: { min: 1000, max: 50000 } },
      after: { amount: { max: 40000, min: 1000 } },
    })
  })
})
