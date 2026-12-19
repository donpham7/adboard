import { describe, expect, it } from "vitest"

import { parseAccept, parseInvite } from "@/lib/invites/validate"

describe("invite form", () => {
  it("accepts a valid staff invite and normalizes the email", () => {
    const result = parseInvite("compliance_manager", {
      email: "  Dana.Reyes@ClearPath.test ",
      role: "compliance_reviewer",
      workspaceId: "",
    })
    expect(result).toEqual({
      ok: true,
      value: { email: "dana.reyes@clearpath.test", role: "compliance_reviewer", workspaceId: null },
    })
  })

  it("rejects an email that isn't one", () => {
    const result = parseInvite("compliance_manager", {
      email: "dana",
      role: "marketer",
      workspaceId: "",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.email).toMatch(/Enter an email address/)
  })

  it("refuses a role the inviter can't give", () => {
    const result = parseInvite("affiliate_manager", {
      email: "sam@partner.test",
      role: "compliance_manager",
      workspaceId: "ws-1",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.role).toBe("Choose a role.")
  })

  it("needs a partner workspace for a partner user", () => {
    const result = parseInvite("affiliate_manager", {
      email: "sam@partner.test",
      role: "affiliate_user",
      workspaceId: "",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.workspace).toMatch(/partner workspace/)
  })

  it("keeps the workspace for a partner user", () => {
    const result = parseInvite("affiliate_manager", {
      email: "sam@partner.test",
      role: "affiliate_user",
      workspaceId: "ws-1",
    })
    expect(result).toEqual({
      ok: true,
      value: { email: "sam@partner.test", role: "affiliate_user", workspaceId: "ws-1" },
    })
  })

  it("drops a workspace sent with a staff invite", () => {
    const result = parseInvite("compliance_manager", {
      email: "pat@clearpath.test",
      role: "marketer",
      workspaceId: "ws-1",
    })
    expect(result.ok && result.value.workspaceId).toBeNull()
  })
})

describe("accept-invite form", () => {
  it("needs a name", () => {
    const result = parseAccept({ name: "   ", password: "a-long-enough-password" })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.name).toBeTruthy()
  })

  it("needs a password of at least 12 characters", () => {
    const short = parseAccept({ name: "Sam", password: "elevenchars" })
    expect(short.ok).toBe(false)
    if (!short.ok) expect(short.errors.password).toBe("Use at least 12 characters.")

    expect(parseAccept({ name: "Sam", password: "twelve-chars" })).toEqual({
      ok: true,
      name: "Sam",
      password: "twelve-chars",
    })
  })
})
