import "server-only"

import { lookup } from "node:dns/promises"

import { ContentError, htmlDocument, normalizeText } from "@/lib/content/text"
import { isAllowedUrl, isPublicIp } from "@/lib/content/url"

export { isAllowedUrl }

// Reads a public web page for a "web page" submission. The address comes from a user, so
// every hop is checked before we connect: http(s) only, regular ports, no login details,
// and every address the name resolves to must be on the public internet.
//
// Known gap: the name is resolved for the check and again by fetch when it connects, so a
// DNS server that answers differently the second time (DNS rebinding) could still point us
// at a private address. Closing it needs a custom connector that pins the checked address;
// accepted for now.

export const MAX_PAGE_BYTES = 3 * 1024 * 1024
const MAX_REDIRECTS = 5
const TIMEOUT_MS = 10_000
const USER_AGENT = "ClearPathAdboard/1.0 (compliance review)"
const REDIRECTS = new Set([301, 302, 303, 307, 308])
const PAGE_TYPES = new Set(["text/html", "application/xhtml+xml", "text/plain"])

const UNREACHABLE = "We couldn't reach that page. Check the address and try again."

export type FetchPageOptions = {
  /** Every IP address the host name resolves to. Defaults to the system resolver. */
  resolve?: (host: string) => Promise<string[]>
  fetchImpl?: typeof fetch
}

async function systemResolve(host: string): Promise<string[]> {
  const addresses = await lookup(host, { all: true, verbatim: true })
  return addresses.map((a) => a.address)
}

/** Rejects as soon as the signal aborts, so a slow DNS answer still counts against the deadline. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener("abort", onAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort))
  })
}

async function assertPublicHost(
  url: URL,
  resolve: (host: string) => Promise<string[]>,
  signal: AbortSignal,
): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (isPublicIp(host)) return // a literal address, already checked by isAllowedUrl
  let addresses: string[]
  try {
    addresses = await untilAborted(resolve(host), signal)
  } catch (e) {
    if (signal.aborted) throw e
    throw new ContentError("We couldn't find that website. Check the address and try again.", { cause: e })
  }
  if (addresses.length === 0) {
    throw new ContentError("We couldn't find that website. Check the address and try again.")
  }
  if (!addresses.every(isPublicIp)) {
    throw new ContentError(
      "That address points to a private network, so we can't open it. Use the page's public address.",
      {
        detail: `${host} resolves to a non-public address`,
      },
    )
  }
}

function checkUrl(raw: string): URL {
  const result = isAllowedUrl(raw)
  if (!result.ok) throw new ContentError(result.error)
  return result.url
}

function statusError(status: number): ContentError {
  if (status === 404 || status === 410) {
    return new ContentError(
      "We couldn't find that page. It may have moved or been taken down. Check the address and try again.",
    )
  }
  if (status === 401 || status === 403) {
    return new ContentError(
      "That page needs a login or doesn't allow automatic reading. Copy and paste the text instead.",
    )
  }
  if (status === 429) return new ContentError("That website is busy right now. Try again in a few minutes.")
  return new ContentError("That website had a problem showing the page. Try again later.", { detail: `HTTP ${status}` })
}

/** Reads the body, refusing to go past the cap. */
async function readCapped(res: Response): Promise<Uint8Array> {
  const tooLarge = () =>
    new ContentError("That page is too large for us to check (over 3 MB). Copy and paste the text instead.")
  const declared = Number(res.headers.get("content-length"))
  if (Number.isFinite(declared) && declared > MAX_PAGE_BYTES) {
    await res.body?.cancel().catch(() => {})
    throw tooLarge()
  }
  if (!res.body) return new Uint8Array()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_PAGE_BYTES) {
      await reader.cancel().catch(() => {})
      throw tooLarge()
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

/** The charset from the Content-Type header, or from a <meta> near the top of an HTML page. */
function charsetOf(contentType: string, body: Uint8Array, isHtml: boolean): string {
  const fromHeader = /charset\s*=\s*"?([\w.:-]+)/i.exec(contentType)?.[1]
  if (fromHeader) return fromHeader
  if (isHtml) {
    const head = new TextDecoder("latin1").decode(body.subarray(0, 2048))
    const fromMeta = /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head)?.[1]
    if (fromMeta) return fromMeta
  }
  return "utf-8"
}

function decode(body: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset).decode(body)
  } catch {
    return new TextDecoder("utf-8").decode(body)
  }
}

/**
 * The readable text of a public web page, the address it ended up at after redirects, and
 * its title. Throws ContentError (with words for the marketer) for anything expected.
 */
export async function fetchPageText(
  url: string,
  opts: FetchPageOptions = {},
): Promise<{ text: string; finalUrl: string; title: string | null }> {
  const resolve = opts.resolve ?? systemResolve
  const fetchImpl = opts.fetchImpl ?? fetch
  let current = checkUrl(url)
  // One deadline for the whole thing: every hop and reading the body.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), TIMEOUT_MS)
  const signal = controller.signal
  try {
    let res: Response
    for (let hop = 0; ; hop++) {
      await assertPublicHost(current, resolve, signal)
      try {
        res = await fetchImpl(current.href, {
          redirect: "manual",
          signal,
          headers: {
            "user-agent": USER_AGENT,
            accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
          },
        })
      } catch (e) {
        if (signal.aborted) throw e
        throw new ContentError(UNREACHABLE, { cause: e })
      }
      if (!REDIRECTS.has(res.status)) break
      await res.body?.cancel().catch(() => {})
      const location = res.headers.get("location")
      if (!location)
        throw new ContentError(UNREACHABLE, {
          detail: `redirect ${res.status} without a location`,
        })
      if (hop >= MAX_REDIRECTS) throw new ContentError("That page redirects too many times, so we couldn't open it.")
      let next: URL
      try {
        next = new URL(location, current)
      } catch (e) {
        throw new ContentError(UNREACHABLE, { cause: e })
      }
      current = checkUrl(next.href)
    }

    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      throw statusError(res.status)
    }
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase()
    const mediaType = contentType.split(";")[0].trim()
    if (!PAGE_TYPES.has(mediaType)) {
      await res.body?.cancel().catch(() => {})
      throw new ContentError(
        "That address isn't a web page we can read (it may be a file or a download). For a PDF or image, upload the file instead.",
        { detail: `content-type ${mediaType || "(none)"}` },
      )
    }

    const isHtml = mediaType !== "text/plain"
    const body = await readCapped(res)
    const source = decode(body, charsetOf(contentType, body, isHtml))
    const { text, title } = isHtml ? htmlDocument(source) : { text: normalizeText(source), title: null }
    if (!text) throw new ContentError("That page has no text we can check.")
    return { text, finalUrl: current.href, title }
  } catch (e) {
    if (e instanceof ContentError) throw e
    if (signal.aborted) {
      throw new ContentError("That page took too long to load. Try again, or copy and paste the text instead.", {
        cause: e,
      })
    }
    throw new ContentError(UNREACHABLE, { cause: e })
  } finally {
    clearTimeout(timer)
  }
}
