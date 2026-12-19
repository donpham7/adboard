import { readFile } from "node:fs/promises"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { emailText, parseEml } from "@/lib/content/email"
import { ContentError } from "@/lib/content/text"

const fixture = (name: string) => readFile(path.join(__dirname, "../fixtures/content", name))

describe("parseEml", () => {
  it("reads the subject and both bodies of an .eml file", async () => {
    const email = await parseEml(new Uint8Array(await fixture("offer.eml")))
    expect(email.subject).toBe("Your rate is waiting — check today")
    expect(email.text).toContain("Plain version: Rates from 7.99% APR.")
    expect(email.html).toContain("<h1>Borrow up to $40,000</h1>")
  })

  it("accepts the file as text or as an ArrayBuffer", async () => {
    const bytes = await fixture("offer.eml")
    const fromString = await parseEml(bytes.toString("utf8"))
    const fromBuffer = await parseEml(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    expect(fromString.subject).toBe("Your rate is waiting — check today")
    expect(fromBuffer.subject).toBe("Your rate is waiting — check today")
  })

  it("gives nulls for parts that aren't there", async () => {
    const email = await parseEml("Content-Type: text/plain\r\n\r\nJust a body.")
    expect(email).toEqual({ subject: null, html: null, text: "Just a body.\n" })
  })
})

describe("emailText", () => {
  it("is the subject line, then the email's readable text", async () => {
    const { subject, html, text } = await parseEml(new Uint8Array(await fixture("offer.eml")))
    expect(emailText(subject, html, text)).toBe(
      [
        "Your rate is waiting — check today",
        "Pre-approved offers inside",
        "Borrow up to $40,000",
        "Rates from 7.99% APR*. It’s fast & easy.",
        "Check your rate",
        "*APR ranges from 7.99% to 35.99%. Subject to credit approval.",
      ].join("\n"),
    )
  })

  it("works on pasted HTML with no subject", () => {
    expect(emailText(null, "<p>Hello&nbsp;there</p><p>Apply today</p>")).toBe("Hello there\nApply today")
  })

  it("uses the plain-text version when there's no HTML, or the HTML has no words", () => {
    expect(emailText("Subject", null, "  Line one\r\n\r\nLine two ")).toBe("Subject\nLine one\nLine two")
    expect(emailText("Subject", "<img src=banner.png>", "Fallback words")).toBe("Subject\nFallback words")
  })

  it("prefers the HTML over the plain-text version", () => {
    expect(emailText(null, "<p>From HTML</p>", "From text")).toBe("From HTML")
  })

  it("refuses an email with no words", () => {
    expect(() => emailText(null, "<div> </div>", "  ")).toThrow(ContentError)
    expect(() => emailText("  ", null, null)).toThrow(
      expect.objectContaining({
        userMessage: "We couldn't find any words in this email.",
      }),
    )
  })
})
