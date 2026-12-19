import { describe, expect, it } from "vitest"

import { isPublicPath, safeRedirectPath } from "@/lib/auth/routes"

describe("isPublicPath", () => {
  it.each(["/login", "/auth/confirm", "/auth/callback"])(
    "lets signed-out visitors reach %s",
    (path) => {
      expect(isPublicPath(path)).toBe(true)
    }
  )

  it.each(["/", "/queue", "/submissions/123", "/loginx", "/authors"])(
    "requires a session for %s",
    (path) => {
      expect(isPublicPath(path)).toBe(false)
    }
  )
})

describe("safeRedirectPath", () => {
  it("returns the user to the page they originally requested", () => {
    expect(safeRedirectPath("/submissions/123?tab=flags")).toBe(
      "/submissions/123?tab=flags"
    )
  })

  it.each([
    ["an absolute URL", "https://evil.example/phish"],
    ["a protocol-relative URL", "//evil.example"],
    ["a backslash trick", "/\\evil.example"],
    ["a control-character trick", "/\t/evil.example"],
    ["a relative path", "queue"],
  ])("refuses to leave the site via %s", (_label, next) => {
    expect(safeRedirectPath(next)).toBe("/")
  })

  it("does not send a freshly signed-in user back to the login page", () => {
    expect(safeRedirectPath("/login?next=/queue")).toBe("/")
  })

  it("falls back to home when no destination was given", () => {
    expect(safeRedirectPath(null)).toBe("/")
    expect(safeRedirectPath(undefined)).toBe("/")
  })
})
