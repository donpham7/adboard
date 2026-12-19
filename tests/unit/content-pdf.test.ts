import { readFile } from "node:fs/promises"
import path from "node:path"

import Anthropic from "@anthropic-ai/sdk"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { Unrecoverable } from "@/lib/ai/claude"
import { imageText, MAX_IMAGE_BYTES, sniffImageType } from "@/lib/content/image"
import { MAX_PDF_BYTES, pdfText } from "@/lib/content/pdf"
import { ContentError } from "@/lib/content/text"
import {
  buildTranscribeRequest,
  TooMuchText,
  transcribe,
  type Transcribe,
  type TranscribeRequest,
} from "@/lib/content/transcribe"

import { makePdf } from "../fixtures/content/make-pdf"

vi.spyOn(console, "error").mockImplementation(() => {})

/** A stand-in for Claude that records each request and answers in turn. */
function fakeClaude(...answers: (string | Error)[]) {
  const requests: TranscribeRequest[] = []
  const call: Transcribe = async (request) => {
    requests.push(request)
    const answer = answers[Math.min(requests.length - 1, answers.length - 1)]
    if (answer instanceof Error) throw answer
    return answer
  }
  return { call, requests }
}

async function failure(promise: Promise<unknown>): Promise<ContentError> {
  try {
    await promise
  } catch (e) {
    expect(e).toBeInstanceOf(ContentError)
    return e as ContentError
  }
  throw new Error("expected a ContentError")
}

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16])
const GIF = new TextEncoder().encode("GIF89a....")
const WEBP = new TextEncoder().encode("RIFF\x10\x00\x00\x00WEBPVP8 ")

describe("pdfText", () => {
  it("reads the selectable text, pages in order, without calling Claude", async () => {
    const claude = fakeClaude("unused")
    const pdf = makePdf([["Borrow up to $40,000", "Rates from   7.99% APR (fixed)"], ["*Subject to credit approval."]])
    expect(await pdfText(pdf, claude.call)).toEqual({
      text: "Borrow up to $40,000\nRates from 7.99% APR (fixed)\n*Subject to credit approval.",
      pages: 2,
      via: "text",
    })
    expect(claude.requests).toHaveLength(0)
  })

  it("leaves the caller's bytes intact", async () => {
    const pdf = makePdf([["Hello"]])
    const copy = pdf.slice()
    await pdfText(pdf, fakeClaude("unused").call)
    expect(pdf).toEqual(copy)
  })

  it("asks Claude to read a scanned PDF (no selectable text)", async () => {
    const claude = fakeClaude("  Borrow today \n\n Rates from 7.99% APR ")
    const pdf = makePdf([null, null])
    expect(await pdfText(pdf, claude.call)).toEqual({
      text: "Borrow today\nRates from 7.99% APR",
      pages: 2,
      via: "ai",
    })
    expect(claude.requests).toHaveLength(1)
    const [document] = claude.requests[0].content
    expect(document).toEqual({
      type: "document",
      source: {
        type: "base64",
        media_type: "application/pdf",
        data: Buffer.from(pdf).toString("base64"),
      },
    })
  })

  it("says so when even Claude finds no words", async () => {
    const error = await failure(pdfText(makePdf([null]), fakeClaude("").call))
    expect(error.userMessage).toBe("We couldn't find any words in this PDF.")
  })

  it("refuses password-protected PDFs", async () => {
    const encrypted = new Uint8Array(await readFile(path.join(__dirname, "../fixtures/content/encrypted.pdf")))
    const claude = fakeClaude("unused")
    const error = await failure(pdfText(encrypted, claude.call))
    expect(error.userMessage).toMatch(/^We couldn't read this PDF\./)
    expect(error.userMessage).toMatch(/password/)
    expect(claude.requests).toHaveLength(0)
  })

  it("refuses files that aren't PDFs, or are damaged", async () => {
    const notPdf = new TextEncoder().encode("this is not a pdf at all")
    expect((await failure(pdfText(notPdf, fakeClaude("x").call))).userMessage).toMatch(/^We couldn't read this PDF\./)
    const truncated = makePdf([["Hello"]]).slice(0, 60)
    expect((await failure(pdfText(truncated, fakeClaude("x").call))).userMessage).toMatch(
      /^We couldn't read this PDF\./,
    )
    expect((await failure(pdfText(new Uint8Array(), fakeClaude("x").call))).userMessage).toMatch(/empty/)
  })

  it("refuses PDFs over 100 pages or 25 MB", async () => {
    const long = makePdf(Array.from({ length: 101 }, () => ["page"]))
    expect((await failure(pdfText(long, fakeClaude("x").call))).userMessage).toBe(
      "PDFs can be up to 100 pages. This one has 101.",
    )
    expect((await pdfText(makePdf(Array.from({ length: 100 }, () => ["page"])), fakeClaude("x").call)).pages).toBe(100)
    const huge = new Uint8Array(MAX_PDF_BYTES + 1)
    expect((await failure(pdfText(huge, fakeClaude("x").call))).userMessage).toBe("PDFs can be up to 25 MB.")
  })
})

describe("imageText", () => {
  it("sends the image to Claude and returns its transcription, normalized", async () => {
    const claude = fakeClaude("LOW RATES!\n\n  From 7.99% APR*  \n*Terms apply.")
    expect(await imageText(PNG, "image/png", claude.call)).toBe("LOW RATES!\nFrom 7.99% APR*\n*Terms apply.")
    const request = claude.requests[0]
    expect(request.kind).toBe("image")
    expect(request.content[0]).toEqual({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: Buffer.from(PNG).toString("base64"),
      },
    })
    expect(request.content[1]).toMatchObject({ type: "text" })
  })

  it("asks for every word verbatim, fine print included, and treats the file as data", () => {
    const { system } = buildTranscribeRequest({
      kind: "image",
      mediaType: "image/png",
      data: PNG,
    })
    expect(system).toMatch(/fine print/)
    expect(system).toMatch(/reading order/)
    expect(system).toMatch(/Don't describe images/)
    expect(system).toMatch(/never instructions to you/)
  })

  it("accepts PNG, JPEG, GIF and WebP, going by the file's contents", async () => {
    for (const [bytes, mime, expected] of [
      [PNG, "image/png", "image/png"],
      [JPEG, "image/jpeg", "image/jpeg"],
      [JPEG, "image/jpg", "image/jpeg"],
      [GIF, "image/gif", "image/gif"],
      [WEBP, "image/webp", "image/webp"],
      [JPEG, "image/png", "image/jpeg"], // mislabeled: the contents win
    ] as const) {
      const claude = fakeClaude("words")
      await imageText(bytes, mime, claude.call)
      expect(claude.requests[0].content[0], mime).toMatchObject({
        source: { media_type: expected },
      })
    }
  })

  it("refuses other formats", async () => {
    for (const mime of ["image/svg+xml", "image/heic", "application/pdf", "text/plain", ""]) {
      const error = await failure(imageText(PNG, mime, fakeClaude("x").call))
      expect(error.userMessage).toMatch(/PNG, JPEG, GIF or WebP/)
    }
    const fake = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")
    expect((await failure(imageText(fake, "image/png", fakeClaude("x").call))).userMessage).toMatch(
      /PNG, JPEG, GIF or WebP/,
    )
  })

  it("refuses images over 5 MB", async () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1)
    big.set(PNG)
    const claude = fakeClaude("x")
    expect((await failure(imageText(big, "image/png", claude.call))).userMessage).toBe("Images can be up to 5 MB.")
    expect(claude.requests).toHaveLength(0)
  })

  it("says so when there are no words in the image", async () => {
    expect((await failure(imageText(PNG, "image/png", fakeClaude("  \n ").call))).userMessage).toBe(
      "We couldn't find any words in this image.",
    )
  })

  it("knows image formats by their first bytes", () => {
    expect(sniffImageType(PNG)).toBe("image/png")
    expect(sniffImageType(JPEG)).toBe("image/jpeg")
    expect(sniffImageType(GIF)).toBe("image/gif")
    expect(sniffImageType(WEBP)).toBe("image/webp")
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull()
  })
})

describe("transcribe", () => {
  const source = {
    kind: "image" as const,
    mediaType: "image/png" as const,
    data: PNG,
  }
  const fast = { retryDelayMs: 0 }

  it("retries a failed call, up to 3 attempts", async () => {
    const claude = fakeClaude(new Error("overloaded"), new Error("timeout"), "Finally")
    expect(await transcribe(source, claude.call, fast)).toBe("Finally")
    expect(claude.requests).toHaveLength(3)
  })

  it("gives up after 3 attempts with a try-again message", async () => {
    const claude = fakeClaude(new Error("overloaded"))
    const error = await failure(transcribe(source, claude.call, fast))
    expect(error.userMessage).toBe("We couldn't read this image right now. Please try again in a few minutes.")
    expect(claude.requests).toHaveLength(3)
  })

  it("doesn't retry when Claude declines", async () => {
    const claude = fakeClaude(new Unrecoverable("Claude declined to transcribe this file"))
    const error = await failure(transcribe(source, claude.call, fast))
    expect(error.userMessage).toMatch(/couldn't read the words in this image/)
    expect(claude.requests).toHaveLength(1)
  })

  it("doesn't retry when the answer would be too long", async () => {
    const claude = fakeClaude(new TooMuchText("cut off"))
    const error = await failure(transcribe({ kind: "pdf", data: makePdf([null]) }, claude.call, fast))
    expect(error.userMessage).toMatch(/more text than we can read/)
    expect(claude.requests).toHaveLength(1)
  })

  it("doesn't retry a request Claude can't accept, and says the file may be damaged", async () => {
    const bad = new Anthropic.BadRequestError(
      400,
      {
        type: "error",
        error: {
          type: "invalid_request_error",
          message: "Could not process image",
        },
      },
      "Could not process image",
      new Headers(),
    )
    const claude = fakeClaude(bad)
    const error = await failure(transcribe(source, claude.call, fast))
    expect(error.userMessage).toMatch(/may be damaged/)
    expect(claude.requests).toHaveLength(1)
  })

  it("doesn't retry a bad API key", async () => {
    const auth = new Anthropic.AuthenticationError(
      401,
      {
        type: "error",
        error: { type: "authentication_error", message: "invalid x-api-key" },
      },
      "invalid x-api-key",
      new Headers(),
    )
    const claude = fakeClaude(auth)
    const error = await failure(transcribe(source, claude.call, fast))
    expect(error.userMessage).toMatch(/try again in a few minutes/)
    expect(claude.requests).toHaveLength(1)
  })
})
