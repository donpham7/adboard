import { describe, expect, it } from "vitest"

import { draftFilePath, fileProblem, formatBytes, isContentType, safeFileName } from "@/lib/submissions/content"

describe("content types", () => {
  it("knows the five kinds of ad", () => {
    for (const t of ["rich_text", "url", "email", "pdf", "image"]) expect(isContentType(t)).toBe(true)
    expect(isContentType("video")).toBe(false)
    expect(isContentType(undefined)).toBe(false)
  })
})

describe("file rules", () => {
  it("takes PDFs up to 25 MB", () => {
    expect(fileProblem("pdf", { type: "application/pdf", size: 1000 })).toBeNull()
    expect(fileProblem("pdf", { type: "application/pdf", size: 26 * 1024 * 1024 })).toBe("PDFs can be up to 25 MB.")
    expect(fileProblem("pdf", { type: "image/png", size: 1000 })).toBe("Choose a PDF file.")
  })

  it("takes common images up to 5 MB, the most Claude reads", () => {
    for (const type of ["image/png", "image/jpeg", "image/gif", "image/webp"]) {
      expect(fileProblem("image", { type, size: 1000 })).toBeNull()
    }
    expect(fileProblem("image", { type: "image/png", size: 6 * 1024 * 1024 })).toBe("Images can be up to 5 MB.")
    expect(fileProblem("image", { type: "image/svg+xml", size: 1000 })).toBe("Choose a PNG, JPG, GIF or WebP image.")
    expect(fileProblem("image", { type: "image/png", size: 0 })).toBe("That file is empty.")
  })
})

describe("safeFileName", () => {
  it("keeps names readable and safe in a storage path", () => {
    expect(safeFileName("Spring Flyer (final) v2.PDF")).toBe("Spring-Flyer-final-v2.pdf")
    expect(safeFileName("../../etc/passwd")).toBe("passwd")
    expect(safeFileName("C:\\Users\\me\\banner.png")).toBe("banner.png")
    expect(safeFileName("   .png")).toBe("file.png")
    expect(safeFileName("ümlaut café.jpg")).toBe("umlaut-cafe.jpg")
  })

  it("puts draft files in the draft folder", () => {
    expect(draftFilePath("w", "s", "a.pdf")).toBe("w/s/draft/a.pdf")
  })
})

describe("formatBytes", () => {
  it("reads like a person would say it", () => {
    expect(formatBytes(340 * 1024)).toBe("340 KB")
    expect(formatBytes(2.1 * 1024 * 1024)).toBe("2.1 MB")
    expect(formatBytes(10)).toBe("1 KB")
  })
})
