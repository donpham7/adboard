import { describe, expect, it } from "vitest"

import {
  addableToPartnerWorkspace,
  canCreateSubmissions,
  canManagePeople,
  canSeeDashboard,
  canSeeScorecards,
  homePath,
  invitableRoles,
  isCompliance,
  type Role,
} from "@/lib/auth/roles"

const ALL: Role[] = [
  "compliance_manager",
  "compliance_reviewer",
  "marketer",
  "affiliate_manager",
  "affiliate_user",
]

describe("home page by role", () => {
  it("sends compliance staff to the review queue", () => {
    expect(homePath("compliance_reviewer", null)).toBe("/queue")
    expect(homePath("compliance_manager", null)).toBe("/queue")
  })

  it("sends the affiliate manager to partner scorecards", () => {
    expect(homePath("affiliate_manager", null)).toBe("/scorecards")
  })

  it("sends marketers and partner users to their workspace", () => {
    expect(homePath("marketer", "ws-1")).toBe("/workspace/ws-1")
    expect(homePath("affiliate_user", "ws-2")).toBe("/workspace/ws-2")
  })

  it("explains when a partner user isn't in a workspace yet", () => {
    expect(homePath("affiliate_user", null)).toBe("/no-workspace")
  })
})

describe("who manages people", () => {
  it("only lets the two managers into settings", () => {
    expect(ALL.filter(canManagePeople)).toEqual(["compliance_manager", "affiliate_manager"])
  })

  it("lets the compliance manager invite staff but not partner users", () => {
    expect(invitableRoles("compliance_manager")).toEqual([
      "compliance_reviewer",
      "compliance_manager",
      "marketer",
      "affiliate_manager",
    ])
  })

  it("lets the affiliate manager invite partner users only", () => {
    expect(invitableRoles("affiliate_manager")).toEqual(["affiliate_user"])
  })

  it("doesn't let anyone else invite", () => {
    for (const role of ["compliance_reviewer", "marketer", "affiliate_user"] as Role[]) {
      expect(invitableRoles(role)).toEqual([])
    }
  })

  it("matches who can be added to a partner workspace", () => {
    expect(addableToPartnerWorkspace("compliance_manager")).toEqual(["marketer", "affiliate_user"])
    expect(addableToPartnerWorkspace("affiliate_manager")).toEqual(["affiliate_user"])
    expect(addableToPartnerWorkspace("compliance_reviewer")).toEqual([])
  })
})

describe("who sees which pages", () => {
  it("treats reviewers and managers as compliance staff", () => {
    expect(ALL.filter(isCompliance)).toEqual(["compliance_manager", "compliance_reviewer"])
  })

  it("shows the dashboard to the compliance manager only", () => {
    expect(ALL.filter(canSeeDashboard)).toEqual(["compliance_manager"])
  })

  it("shows scorecards to compliance staff and the affiliate manager", () => {
    expect(ALL.filter(canSeeScorecards)).toEqual([
      "compliance_manager",
      "compliance_reviewer",
      "affiliate_manager",
    ])
  })
})

describe("who sends work for review", () => {
  it("lets marketers and partner staff create submissions", () => {
    expect(ALL.filter(canCreateSubmissions)).toEqual(["marketer", "affiliate_user"])
  })
})
