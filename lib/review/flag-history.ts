import type { FlagView } from "@/lib/checks/flag-view"

import type { FlagStatus } from "./decision-state"

/** A flag as one version shows it, with the version it was first found in when that's earlier. */
export type VersionFlag = FlagView & { firstFound?: number | null }

/**
 * Where a flag stands in one version (flags persist across versions; each version where it
 * was found has an occurrence):
 * - `here`: found in this version, with the earliest version it was found in if earlier
 *   (it was carried forward);
 * - `gone`: no longer applies and was last found in the version before, so this version
 *   fixed it; `occurrence` is that last one;
 * - null: not part of this version.
 */
export function placeFlag<O extends { versionNumber: number }>(
  occurrences: O[],
  status: FlagStatus,
  version: number,
): { kind: "here"; occurrence: O; firstFound: number | null } | { kind: "gone"; occurrence: O } | null {
  const here = occurrences.find((o) => o.versionNumber === version)
  if (here) {
    const first = Math.min(...occurrences.map((o) => o.versionNumber))
    return { kind: "here", occurrence: here, firstFound: first < version ? first : null }
  }
  if (status !== "outdated" || occurrences.length === 0) return null
  const last = occurrences.reduce((a, b) => (b.versionNumber > a.versionNumber ? b : a))
  return last.versionNumber === version - 1 ? { kind: "gone", occurrence: last } : null
}
