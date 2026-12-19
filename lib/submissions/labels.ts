import type { Database } from "@/lib/supabase/database.types"

type Enums = Database["public"]["Enums"]
export type Product = Enums["product"]
export type Channel = Enums["channel"]
export type SubmissionStatus = Enums["submission_status"]
export type ContentType = Enums["content_type"]

/** Everyday names for products, in the order people pick them. */
export const PRODUCT_LABEL: Record<Product, string> = {
  personal_loan: "Personal loan",
  credit_card: "Credit card",
  mortgage_prequal: "Mortgage prequalification",
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  web: "Website",
  social: "Social media",
  email: "Email",
  sms: "Text message",
  display_ad: "Display ad",
  search_ad: "Search ad",
  video: "Video",
  print: "Print",
  other: "Other",
}

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
}

export const CONTENT_TYPE_LABEL: Record<ContentType, string> = {
  rich_text: "Text",
  url: "Web page",
  email: "Email",
  pdf: "PDF",
  image: "Image",
}

export const PRODUCTS = Object.keys(PRODUCT_LABEL) as Product[]
export const CHANNELS = Object.keys(CHANNEL_LABEL) as Channel[]

export function isProduct(value: unknown): value is Product {
  return typeof value === "string" && value in PRODUCT_LABEL
}

export function isChannel(value: unknown): value is Channel {
  return typeof value === "string" && value in CHANNEL_LABEL
}

/** Statuses where the submitter is still working on it. */
export function isEditable(status: SubmissionStatus) {
  return status === "draft" || status === "changes_requested"
}

export const TITLE_MAX = 120
export const NOTE_MAX = 1000
