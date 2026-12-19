import { describe, expect, it } from "vitest"

import { rulesFor, runRules, type ProductTerms, type Rule, type Scope } from "@/lib/rules/engine"
import { normalize } from "@/lib/rules/normalize"

// Rules shaped like the starter set in the rules migration.
const base = {
  suggested_fix: "Fix it",
  severity: "high" as const,
  products: [],
  channels: [],
  content_types: [],
  workspace_kinds: [],
  active: true,
}
const RULES: Rule[] = [
  {
    ...base,
    id: "REGZ_TRIGGER_TERM_NO_APR",
    title: "Payment, term or rate without the APR",
    description: "Needs the APR nearby.",
    kind: "trigger_companion",
    params: {
      triggers: ["{payment}", "{term}", "{down_payment}", "{rate}"],
      companions: ["apr", "annual percentage rate"],
      window: 20,
    },
    products: ["personal_loan", "mortgage_prequal"],
  },
  {
    ...base,
    id: "REGZ_INTRO_RATE_NOT_LABELED",
    title: "Promotional rate not labeled",
    description: "Label it intro.",
    kind: "trigger_companion",
    params: { triggers: ["0%"], companions: ["intro", "introductory"], window: 3 },
    products: ["credit_card"],
  },
  {
    ...base,
    id: "UDAAP_GUARANTEED_APPROVAL",
    title: "Promises guaranteed approval",
    description: "Approval isn't guaranteed.",
    kind: "banned_phrase",
    params: { phrases: ["guaranteed approval", "can't be denied"] },
  },
  {
    ...base,
    id: "FCRA_PREAPPROVED_ON_PREQUAL",
    title: "Pre-approved on prequal",
    description: "Prequalified isn't pre-approved.",
    severity: "medium",
    kind: "banned_phrase",
    params: { phrases: ["pre-approved", "preapproved"] },
    products: ["mortgage_prequal"],
  },
  {
    ...base,
    id: "SAFE_NMLS_ID_MISSING",
    title: "NMLS ID missing",
    description: "Show the NMLS ID.",
    kind: "required_phrase",
    params: { phrases: ["nmls"] },
    products: ["mortgage_prequal"],
  },
  {
    ...base,
    id: "FTC_PAID_RELATIONSHIP_UNDISCLOSED",
    title: "Paid relationship not disclosed",
    description: "Say you're paid.",
    kind: "required_phrase",
    params: { phrases: ["advertiser disclosure", "we may earn"] },
    workspace_kinds: ["affiliate"],
  },
  {
    ...base,
    id: "CANSPAM_UNSUBSCRIBE_MISSING",
    title: "No unsubscribe",
    description: "Add unsubscribe.",
    severity: "medium",
    kind: "required_phrase",
    params: { phrases: ["unsubscribe"] },
    channels: ["email"],
  },
  {
    ...base,
    id: "REGZ_RATE_NOT_OFFERED",
    title: "Rate not offered",
    description: "Rate not offered.",
    kind: "product_terms",
    params: { measure: "apr" },
  },
  {
    ...base,
    id: "REGZ_AMOUNT_NOT_OFFERED",
    title: "Amount not offered",
    description: "Amount not offered.",
    severity: "medium",
    kind: "product_terms",
    params: { measure: "amount" },
    products: ["personal_loan"],
  },
  {
    ...base,
    id: "UDAAP_MISLEADING_CLAIM",
    title: "Misleading claim",
    description: "Judged by AI.",
    severity: "medium",
    kind: "ai",
    params: {},
  },
]

const LOAN_TERMS: ProductTerms = {
  apr_ranges: [{ min: 7.99, max: 35.99 }],
  amount: { min: 1000, max: 50000 },
}
const CARD_TERMS: ProductTerms = {
  apr_ranges: [
    { min: 0, max: 0, label: "intro" },
    { min: 19.99, max: 29.99 },
  ],
}

const loanWeb: Scope = { product: "personal_loan", channel: "web", contentType: "rich_text", workspaceKind: "internal" }

function check(text: string, scope: Partial<Scope> = {}, terms: ProductTerms | null = LOAN_TERMS) {
  return runRules(text, RULES, { ...loanWeb, ...scope }, terms)
}
const ids = (text: string, scope: Partial<Scope> = {}, terms: ProductTerms | null = LOAN_TERMS) =>
  check(text, scope, terms).map((f) => f.ruleId)

describe("which rules apply", () => {
  it("only runs active, code-checked rules that match the submission", () => {
    const picked = rulesFor(
      [...RULES, { ...RULES[2], id: "OFF", active: false }],
      { product: "credit_card", channel: "web", contentType: "rich_text", workspaceKind: "internal" },
    ).map((r) => r.id)
    expect(picked).toEqual([
      "REGZ_INTRO_RATE_NOT_LABELED",
      "UDAAP_GUARANTEED_APPROVAL",
      "REGZ_RATE_NOT_OFFERED",
    ])
  })
})

describe("must not say", () => {
  it("flags the phrase and quotes the ad's own words", () => {
    const [finding] = check("Apply now. Guaranteed  Approval for everyone!")
    expect(finding).toMatchObject({
      ruleId: "UDAAP_GUARANTEED_APPROVAL",
      quote: "Guaranteed  Approval",
      explanation: "Approval isn't guaranteed.",
      suggestedFix: "Fix it",
    })
  })

  it("matches curly apostrophes and every place the phrase appears", () => {
    expect(ids("You can’t be denied. Really, you can't be denied.")).toEqual([
      "UDAAP_GUARANTEED_APPROVAL",
      "UDAAP_GUARANTEED_APPROVAL",
    ])
  })

  it("matches whole words only", () => {
    expect(ids("Our nonguaranteed approvals process")).toEqual([])
  })

  it("treats hyphens and spaces alike, and applies only to its product", () => {
    expect(ids("You're pre approved!", { product: "mortgage_prequal" })).toContain("FCRA_PREAPPROVED_ON_PREQUAL")
    expect(ids("You're pre-approved!", { product: "personal_loan" })).not.toContain("FCRA_PREAPPROVED_ON_PREQUAL")
  })
})

describe("must say", () => {
  it("flags a missing phrase once, with no place in the text", () => {
    const findings = check("Rates from 5.5% APR. Equal Housing Lender.", { product: "mortgage_prequal" }, null)
    expect(findings).toEqual([
      expect.objectContaining({ ruleId: "SAFE_NMLS_ID_MISSING", start: null, quote: null }),
    ])
  })

  it("is satisfied by any one of its phrases", () => {
    expect(ids("NMLS #2045871. Rates from 5.5% APR.", { product: "mortgage_prequal" }, null)).toEqual([])
  })

  it("applies only to its channel or workspace kind", () => {
    expect(ids("Low rates, 9.99% APR.", { channel: "email" })).toEqual(["CANSPAM_UNSUBSCRIBE_MISSING"])
    expect(ids("Low rates, 9.99% APR.", { workspaceKind: "affiliate" })).toEqual([
      "FTC_PAID_RELATIONSHIP_UNDISCLOSED",
    ])
    expect(ids("Advertiser disclosure: we may earn a fee. 9.99% APR.", { workspaceKind: "affiliate" })).toEqual([])
  })

  it("says nothing about an empty ad", () => {
    expect(ids("   ", { channel: "email" })).toEqual([])
  })
})

describe("needs nearby", () => {
  it("flags a payment with no APR nearby, in any common wording", () => {
    for (const ad of ["Just $199/mo!", "Only $199 per month", "Monthly payments of $199"]) {
      expect(ids(ad)).toEqual(["REGZ_TRIGGER_TERM_NO_APR"])
    }
  })

  it("is satisfied when the APR is within the window", () => {
    expect(ids("$199/month for 36 months at 9.99% APR.")).toEqual([])
    expect(ids("Rates from 9.99% (annual percentage rate).")).toEqual([])
  })

  it("flags each trigger that's too far from the APR", () => {
    const far = "Borrow with a 36 month plan. " + "word ".repeat(25) + "9.99% APR."
    const findings = check(far)
    expect(findings.map((f) => f.quote)).toEqual(["36 month"])
  })

  it("flags a down payment and a bare rate", () => {
    const mortgage = check("Just 3% down! NMLS #2045871", { product: "mortgage_prequal" }, null)
    expect(mortgage.map((f) => f.quote)).toEqual(["3% down"])
    expect(check("Rates as low as 8.5%").map((f) => f.quote)).toEqual(["8.5%"])
  })

  it("uses a short window when the rule asks for one", () => {
    const card = { product: "credit_card" as const }
    expect(ids("0% intro APR for 15 months", card, CARD_TERMS)).toEqual([])
    expect(ids("0% APR on purchases. Intro offer.", card, CARD_TERMS)).toEqual(["REGZ_INTRO_RATE_NOT_LABELED"])
  })
})

describe("matches our terms", () => {
  it("flags a rate ClearPath doesn't offer and says what it does offer", () => {
    const [finding] = check("Rates from 2.99% APR.")
    expect(finding.ruleId).toBe("REGZ_RATE_NOT_OFFERED")
    expect(finding.quote).toBe("2.99%")
    expect(finding.explanation).toBe("2.99% isn’t a rate ClearPath offers. Personal loan APRs are 7.99%–35.99%.")
  })

  it("accepts rates inside any offered range", () => {
    expect(ids("7.99%–35.99% APR", {}, LOAN_TERMS)).toEqual([])
    expect(ids("0% intro APR, then 19.99% APR", { product: "credit_card" }, CARD_TERMS)).toEqual([])
  })

  it("ignores percentages that aren't rates", () => {
    expect(ids("Save 20% off fees. 3% cash back. 9.99% APR.")).toEqual([])
  })

  it("flags a loan amount outside the range, but not a payment", () => {
    const findings = check("Borrow up to $100,000. Payments from $199/mo at 9.99% APR.")
    expect(findings.map((f) => [f.ruleId, f.quote])).toEqual([["REGZ_AMOUNT_NOT_OFFERED", "$100,000"]])
    expect(findings[0].explanation).toBe(
      "$100,000 is outside what ClearPath offers. Personal loan amounts run from $1,000 to $50,000.",
    )
  })

  it("skips the check when there are no terms", () => {
    expect(ids("Rates from 2.99% APR.", {}, null)).toEqual([])
  })
})

describe("findings", () => {
  it("come back in the order they appear, with exact offsets into the ad", () => {
    const ad = "Guaranteed approval!\nRates from 2.99% APR."
    const findings = check(ad)
    expect(findings.map((f) => f.ruleId)).toEqual(["UDAAP_GUARANTEED_APPROVAL", "REGZ_RATE_NOT_OFFERED"])
    for (const f of findings) expect(ad.slice(f.start!, f.end!)).toBe(f.quote)
  })

  it("never come from AI-only rules", () => {
    expect(ids("Best rates in the universe, 9.99% APR.")).toEqual([])
  })
})

describe("text cleanup", () => {
  it("keeps a map back to the original text", () => {
    const n = normalize("  Pre–Approved\u00a0NOW ")
    expect(n.text).toBe("pre approved now")
    expect(n.map[0]).toBe(2)
  })
})
