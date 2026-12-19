import { describe, expect, it } from "vitest"

import { pickVersions, versionHref } from "@/lib/submissions/versions"

const numbers = [1, 2, 3]

describe("pick versions", () => {
  it("shows the latest version by default", () => {
    expect(pickVersions(numbers, 3, {})).toEqual({ viewed: 3, compare: null })
  })

  it("shows an earlier version from ?v=", () => {
    expect(pickVersions(numbers, 3, { v: "1" })).toEqual({ viewed: 1, compare: null })
  })

  it("falls back to the latest for unknown or odd values", () => {
    for (const v of ["9", "0", "-1", "1.5", "two", "", ["1", "2"]]) {
      expect(pickVersions(numbers, 3, { v }).viewed).toBe(3)
    }
  })

  it("compares only with an earlier version", () => {
    expect(pickVersions(numbers, 3, { compare: "1" })).toEqual({ viewed: 3, compare: 1 })
    expect(pickVersions(numbers, 3, { v: "2", compare: "1" })).toEqual({ viewed: 2, compare: 1 })
    expect(pickVersions(numbers, 3, { v: "2", compare: "2" }).compare).toBeNull()
    expect(pickVersions(numbers, 3, { v: "1", compare: "3" }).compare).toBeNull()
    expect(pickVersions(numbers, 3, { compare: "7" }).compare).toBeNull()
  })
})

describe("version links", () => {
  it("leaves out the version for the latest", () => {
    expect(versionHref("abc", { viewed: 3, latest: 3 })).toBe("/submissions/abc")
    expect(versionHref("abc", { viewed: 3, latest: 3, compare: 1 })).toBe("/submissions/abc?compare=1")
  })

  it("names an earlier version and a comparison", () => {
    expect(versionHref("abc", { viewed: 1, latest: 3 })).toBe("/submissions/abc?v=1")
    expect(versionHref("abc", { viewed: 2, latest: 3, compare: 1 })).toBe("/submissions/abc?v=2&compare=1")
  })
})
