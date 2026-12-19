/**
 * Named patterns a trigger can use, written as `{name}` in a rule's triggers. They match
 * the cleaned text (lower case, dashes as spaces), so "$199/mo" and "$199 per month" both
 * count as a payment.
 */
const MONEY = String.raw`\$ ?\d[\d,]*(?:\.\d{1,2})?`
const PERIOD = String.raw`(?:mo|month|wk|week|yr|year)s?`

export const PATTERNS: Record<string, string> = {
  // 5.99%, 6.5 %, 0%
  rate: String.raw`\d{1,2}(?:\.\d{1,3})? ?%`,
  // $199/mo, $199 per month, $199 a month, monthly payments of $199
  payment: String.raw`${MONEY} ?(?:\/|per |a |each )${PERIOD}\b|\bpayments? (?:of |as low as |from )?${MONEY}`,
  // 36 months, 5 years, 60 monthly payments
  term: String.raw`\b\d{1,3} ?(?:months?|years?|yrs?|monthly payments)\b`,
  // 3% down, $10,000 down
  down_payment: String.raw`(?:\d{1,2}(?:\.\d+)? ?%|${MONEY}) down\b`,
}

/** A trigger as a regular expression: `{name}` uses a pattern, anything else is a phrase. */
export function triggerRegex(trigger: string, normalizedPhrase: string): RegExp {
  const name = /^\{([a-z_]+)\}$/.exec(trigger.trim())?.[1]
  if (name && PATTERNS[name]) return new RegExp(PATTERNS[name], "g")
  const escaped = normalizedPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(String.raw`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "g")
}

/** Percentages and dollar amounts with their value, for checking against product terms. */
export const RATE_VALUE = /(\d{1,2}(?:\.\d{1,3})?) ?%/g
export const MONEY_VALUE = /\$ ?(\d[\d,]*(?:\.\d{1,2})?)/g
