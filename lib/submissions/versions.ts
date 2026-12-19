type Param = string | string[] | undefined

/** A version number from the address, or null when it isn't one of `numbers`. */
function pick(value: Param, numbers: number[]): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null
  const n = Number(value)
  return numbers.includes(n) ? n : null
}

/**
 * Which sent version to show (`?v=`) and which earlier one to compare it with (`?compare=`).
 * Anything missing or unknown falls back to the latest version and no comparison.
 */
export function pickVersions(
  numbers: number[],
  latest: number,
  params: { v?: Param; compare?: Param },
): { viewed: number; compare: number | null } {
  const viewed = pick(params.v, numbers) ?? latest
  const compare = pick(params.compare, numbers)
  return { viewed, compare: compare !== null && compare < viewed ? compare : null }
}

/** The address of a version, and optionally a comparison; the latest version needs no `v`. */
export function versionHref(
  submissionId: string,
  { viewed, latest, compare = null }: { viewed: number; latest: number; compare?: number | null },
) {
  const query = new URLSearchParams()
  if (viewed !== latest) query.set("v", String(viewed))
  if (compare !== null) query.set("compare", String(compare))
  const qs = query.toString()
  return `/submissions/${submissionId}${qs ? `?${qs}` : ""}`
}
