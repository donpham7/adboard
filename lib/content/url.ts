// Which web addresses we'll fetch. Pure (no Node APIs), so forms can check an address
// before saving; lib/content/fetch-page.ts also checks every address the name resolves to.

export const MAX_URL_LENGTH = 2000

const NOT_A_PAGE = "That doesn't look like a web page address. It should start with https://"
const PRIVATE = "That address points to a private network, so we can't open it. Use the page's public address."

/** The checks that need no network: scheme, port, no login details, no private hosts. */
export function isAllowedUrl(raw: string): { ok: true; url: URL } | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: "Enter the page's web address." }
  if (value.length > MAX_URL_LENGTH) return { ok: false, error: "That web address is too long." }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return { ok: false, error: NOT_A_PAGE }
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, error: NOT_A_PAGE }
  if (url.username || url.password) {
    return {
      ok: false,
      error: "Remove the username or password from the address and try again.",
    }
  }
  if (url.port !== "" && url.port !== "80" && url.port !== "443") {
    return {
      ok: false,
      error: "We can only open regular web addresses (without a port number like :8080).",
    }
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "")
  if (!host) return { ok: false, error: NOT_A_PAGE }

  const ip = literalIp(host)
  if (ip) return isPublicIp(ip) ? { ok: true, url } : { ok: false, error: PRIVATE }
  if (isPrivateName(host)) return { ok: false, error: PRIVATE }
  return { ok: true, url }
}

/** Names that never belong to a public website. */
function isPrivateName(host: string): boolean {
  if (!host.includes(".")) return true // "localhost", "intranet", bare machine names
  const last = host.slice(host.lastIndexOf(".") + 1)
  if (
    [
      "localhost",
      "local",
      "internal",
      "intranet",
      "lan",
      "home",
      "corp",
      "localdomain",
      "test",
      "invalid",
      "example",
    ].includes(last)
  ) {
    return true
  }
  return host.endsWith(".home.arpa") || host === "localhost.localdomain"
}

/** The IP address in a URL hostname (the WHATWG parser has already normalized it), or null. */
function literalIp(host: string): string | null {
  if (host.startsWith("[") && host.endsWith("]")) return host.slice(1, -1)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host
  return null
}

/**
 * True for addresses on the public internet. False for private, loopback, link-local,
 * unspecified, shared (CGNAT), multicast, broadcast, documentation, benchmarking and
 * reserved ranges, and for anything that isn't a valid IPv4 or IPv6 address.
 */
export function isPublicIp(address: string): boolean {
  const v4 = parseIpv4(address)
  if (v4) return isPublicIpv4(v4)
  const v6 = parseIpv6(address)
  if (v6) return isPublicIpv6(v6)
  return false
}

function parseIpv4(address: string): number[] | null {
  const parts = address.split(".")
  if (parts.length !== 4) return null
  const bytes = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN))
  return bytes.every((b) => b >= 0 && b <= 255) ? bytes : null
}

function isPublicIpv4([a, b, c]: number[]): boolean {
  if (a === 0) return false // "this network", 0.0.0.0
  if (a === 10) return false // private
  if (a === 100 && b >= 64 && b <= 127) return false // shared address space (CGNAT)
  if (a === 127) return false // loopback
  if (a === 169 && b === 254) return false // link-local (incl. cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return false // private
  if (a === 192 && b === 0 && c === 0) return false // IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return false // documentation
  if (a === 192 && b === 88 && c === 99) return false // 6to4 relay
  if (a === 192 && b === 168) return false // private
  if (a === 198 && (b === 18 || b === 19)) return false // benchmarking
  if (a === 198 && b === 51 && c === 100) return false // documentation
  if (a === 203 && b === 0 && c === 113) return false // documentation
  if (a >= 224) return false // multicast, reserved, broadcast
  return true
}

/** Eight 16-bit groups, or null. Accepts "::" shortening, a dotted IPv4 tail and a %zone. */
function parseIpv6(address: string): number[] | null {
  let value = address.toLowerCase()
  const zone = value.indexOf("%")
  if (zone >= 0) value = value.slice(0, zone)
  if (!value.includes(":")) return null

  // A dotted IPv4 tail (::ffff:1.2.3.4) becomes two hex groups.
  const lastColon = value.lastIndexOf(":")
  const tail = value.slice(lastColon + 1)
  if (tail.includes(".")) {
    const v4 = parseIpv4(tail)
    if (!v4) return null
    value = `${value.slice(0, lastColon + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`
  }

  const halves = value.split("::")
  if (halves.length > 2) return null
  const split = (s: string) => (s === "" ? [] : s.split(":"))
  const head = split(halves[0])
  const rest = halves.length === 2 ? split(halves[1]) : []
  const all = [...head, ...rest]
  if (!all.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null
  const nums = (groups: string[]) => groups.map((g) => parseInt(g, 16))
  if (halves.length === 1) return all.length === 8 ? nums(all) : null
  if (all.length > 7) return null
  return [...nums(head), ...new Array<number>(8 - all.length).fill(0), ...nums(rest)]
}

function isPublicIpv6(g: number[]): boolean {
  const embeddedV4 = () => [g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff]
  // IPv4-mapped ::ffff:a.b.c.d and NAT64 64:ff9b::a.b.c.d: judge the IPv4 address inside.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPublicIpv4(embeddedV4())
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isPublicIpv4(embeddedV4())
  // Only global unicast (2000::/3) is public. That excludes unspecified ::, loopback ::1,
  // unique-local fc00::/7, link-local fe80::/10, site-local fec0::/10 and multicast ff00::/8.
  if ((g[0] & 0xe000) !== 0x2000) return false
  if (g[0] === 0x2001 && g[1] < 0x200) return false // 2001::/23 IETF protocol assignments (incl. Teredo)
  if (g[0] === 0x2001 && g[1] === 0xdb8) return false // documentation
  if (g[0] === 0x2002) return false // 6to4: can wrap any IPv4 address
  if (g[0] === 0x3fff && g[1] < 0x1000) return false // 3fff::/20 documentation
  return true
}
