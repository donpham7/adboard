import { describe, expect, it } from "vitest"

import { placeFlag } from "@/lib/review/flag-history"

const found = (...versions: number[]) => versions.map((versionNumber) => ({ versionNumber, quote: `in ${versionNumber}` }))

describe("a flag's place in a version", () => {
  it("is new when first found in this version", () => {
    expect(placeFlag(found(2), "open", 2)).toEqual({ kind: "here", occurrence: found(2)[0], firstFound: null })
  })

  it("was carried forward when also found in earlier versions", () => {
    const place = placeFlag(found(1, 2, 3), "confirmed", 3)
    expect(place).toEqual({ kind: "here", occurrence: { versionNumber: 3, quote: "in 3" }, firstFound: 1 })
  })

  it("shows a carried flag on an earlier version from where it was then", () => {
    expect(placeFlag(found(1, 2), "open", 1)).toMatchObject({ kind: "here", firstFound: null })
  })

  it("was fixed by this version when it no longer applies and was in the one before", () => {
    expect(placeFlag(found(1, 2), "outdated", 3)).toEqual({ kind: "gone", occurrence: { versionNumber: 2, quote: "in 2" } })
  })

  it("isn't part of a version it was never in or was fixed before", () => {
    expect(placeFlag(found(1), "outdated", 3)).toBeNull()
    expect(placeFlag(found(1), "dismissed", 2)).toBeNull()
    expect(placeFlag(found(3), "open", 2)).toBeNull()
    expect(placeFlag([], "outdated", 2)).toBeNull()
  })
})
