import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { fetchPageText, isAllowedUrl, MAX_PAGE_BYTES } from "@/lib/content/fetch-page"
import { ContentError } from "@/lib/content/text"
import { isPublicIp } from "@/lib/content/url"

const PUBLIC = "93.184.215.14"

type Route = (init: RequestInit) => Response | Promise<Response>

/** A fake network: host names resolve through `dns`, requests are answered from `routes`. */
function network(routes: Record<string, Route>, dns: Record<string, string[]> = {}) {
  const requests: { url: string; init: RequestInit }[] = []
  const resolve = vi.fn(async (host: string) => {
    if (host in dns) return dns[host]
    if (host.endsWith(".example.com") || host === "example.com") return [PUBLIC]
    throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), {
      code: "ENOTFOUND",
    })
  })
  const fetchImpl = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    requests.push({ url, init })
    const route = routes[url]
    if (!route) return new Response("not found", { status: 404 })
    return route(init)
  }) as unknown as typeof fetch
  return { resolve, fetchImpl, requests }
}

const html =
  (body: string, headers: Record<string, string> = {}) =>
  () =>
    new Response(body, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", ...headers },
    })

const redirect =
  (to: string, status = 302) =>
  () =>
    new Response(null, { status, headers: { location: to } })

async function failure(promise: Promise<unknown>): Promise<ContentError> {
  try {
    await promise
  } catch (e) {
    expect(e).toBeInstanceOf(ContentError)
    return e as ContentError
  }
  throw new Error("expected a ContentError")
}

describe("isAllowedUrl", () => {
  it("accepts ordinary public web addresses", () => {
    for (const url of [
      "https://clearpath.example.com/loans?utm=1#top",
      "http://example.com",
      "https://example.com:443/a",
      "http://example.com:80/",
      `http://${PUBLIC}/`,
      "https://[2606:2800:220:1:248:1893:25c8:1946]/",
      "  https://example.com/padded  ",
    ]) {
      expect(isAllowedUrl(url).ok, url).toBe(true)
    }
  })

  it("refuses other schemes, odd ports, login details and over-long addresses", () => {
    for (const url of [
      "",
      "not a url",
      "ftp://example.com/file",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/html,hi",
      "https://example.com:8443/",
      "http://example.com:22/",
      "https://user:pass@example.com/",
      "https://user@example.com/",
      `https://example.com/${"a".repeat(2000)}`,
    ]) {
      const result = isAllowedUrl(url)
      expect(result.ok, url).toBe(false)
      if (!result.ok) expect(result.error).not.toMatch(/SSRF|MIME|parse/i)
    }
  })

  it("refuses private, loopback and local addresses however they're written", () => {
    for (const url of [
      "http://localhost/",
      "http://LOCALHOST./",
      "http://app.localhost/",
      "http://printer.local/",
      "http://intranet/",
      "http://db.internal/",
      "http://127.0.0.1/",
      "http://127.1/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://0.0.0.0/",
      "http://10.1.2.3/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://100.64.0.1/",
      "http://[::1]/",
      "http://[::]/",
      "http://[fd00::1]/",
      "http://[fe80::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:10.0.0.1]/",
    ]) {
      expect(isAllowedUrl(url).ok, url).toBe(false)
    }
  })
})

describe("isPublicIp", () => {
  it("knows the reserved IPv4 ranges", () => {
    const blocked = [
      "0.1.2.3",
      "10.0.0.1",
      "100.64.0.1",
      "100.127.255.255",
      "127.0.0.1",
      "169.254.1.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.0.0.8",
      "192.0.2.1",
      "192.168.0.1",
      "198.18.0.1",
      "198.19.255.255",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "239.255.255.250",
      "240.0.0.1",
      "255.255.255.255",
    ]
    for (const ip of blocked) expect(isPublicIp(ip), ip).toBe(false)
    for (const ip of ["8.8.8.8", "1.1.1.1", PUBLIC, "100.63.255.255", "100.128.0.1", "172.15.0.1", "172.32.0.1"]) {
      expect(isPublicIp(ip), ip).toBe(true)
    }
  })

  it("knows the reserved IPv6 ranges, including IPv4 addresses wrapped in IPv6", () => {
    const blocked = [
      "::",
      "::1",
      "fc00::1",
      "fdff:ffff::1",
      "fe80::1%en0",
      "febf::1",
      "fec0::1",
      "ff02::1",
      "2001:db8::1",
      "2001::1",
      "2002:7f00:1::",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:192.168.1.1",
      "64:ff9b::10.0.0.1",
      "::127.0.0.1",
      "100::1",
    ]
    for (const ip of blocked) expect(isPublicIp(ip), ip).toBe(false)
    for (const ip of ["2606:4700:4700::1111", "2a00:1450:4001:81c::200e", "::ffff:8.8.8.8", "64:ff9b::8.8.8.8"]) {
      expect(isPublicIp(ip), ip).toBe(true)
    }
  })

  it("refuses anything that isn't an address", () => {
    for (const ip of ["", "example.com", "1.2.3", "1.2.3.256", "1::2::3", "12345::", "1:2:3:4:5:6:7:8:9"]) {
      expect(isPublicIp(ip), ip).toBe(false)
    }
  })
})

describe("fetchPageText", () => {
  it("returns the page's readable text, title and address", async () => {
    const net = network({
      "https://clearpath.example.com/loans": html(
        "<html><head><title>Personal loans</title></head><body><h1>Borrow up to $40,000</h1><p>Rates from 7.99% APR.</p></body></html>",
      ),
    })
    const page = await fetchPageText("https://clearpath.example.com/loans", net)
    expect(page).toEqual({
      text: "Borrow up to $40,000\nRates from 7.99% APR.",
      finalUrl: "https://clearpath.example.com/loans",
      title: "Personal loans",
    })
    const { init } = net.requests[0]
    expect(init.redirect).toBe("manual")
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(new Headers(init.headers).get("user-agent")).toBe("ClearPathAdboard/1.0 (compliance review)")
  })

  it("reads plain-text pages", async () => {
    const net = network({
      "https://example.com/terms.txt": () =>
        new Response("  Terms apply.\r\n\r\nSee site.  ", {
          headers: { "content-type": "text/plain" },
        }),
    })
    expect(await fetchPageText("https://example.com/terms.txt", net)).toEqual({
      text: "Terms apply.\nSee site.",
      finalUrl: "https://example.com/terms.txt",
      title: null,
    })
  })

  it("follows redirects, checking every address on the way", async () => {
    const net = network({
      "http://example.com/go": redirect("https://www.example.com/start", 301),
      "https://www.example.com/start": redirect("/final"),
      "https://www.example.com/final": html("<p>Arrived</p>"),
    })
    const page = await fetchPageText("http://example.com/go", net)
    expect(page.finalUrl).toBe("https://www.example.com/final")
    expect(page.text).toBe("Arrived")
    expect(net.resolve.mock.calls.map(([h]) => h)).toEqual(["example.com", "www.example.com", "www.example.com"])
  })

  it("refuses a redirect to a private address and never requests it", async () => {
    const net = network({
      "https://example.com/": redirect("http://169.254.169.254/latest/meta-data/"),
    })
    const error = await failure(fetchPageText("https://example.com/", net))
    expect(error.userMessage).toMatch(/private network/)
    expect(net.requests.map((r) => r.url)).toEqual(["https://example.com/"])
  })

  it("refuses a redirect to a name that resolves to a private address", async () => {
    const net = network(
      { "https://example.com/": redirect("https://sneaky.attacker.test.com/") },
      { "sneaky.attacker.test.com": ["10.0.0.5"] },
    )
    await failure(fetchPageText("https://example.com/", net))
    expect(net.requests).toHaveLength(1)
  })

  it("refuses a name if any of its addresses is private", async () => {
    const net = network(
      { "https://mixed.example.org/": html("<p>hi</p>") },
      { "mixed.example.org": [PUBLIC, "127.0.0.1"] },
    )
    const error = await failure(fetchPageText("https://mixed.example.org/", net))
    expect(error.userMessage).toMatch(/private network/)
    expect(net.requests).toHaveLength(0)
  })

  it("refuses IPv6 private answers too", async () => {
    const net = network({}, { "v6.example.org": ["fd12:3456::1"] })
    await failure(fetchPageText("https://v6.example.org/", net))
    expect(net.requests).toHaveLength(0)
  })

  it("gives up after 5 redirects", async () => {
    const routes: Record<string, Route> = {}
    for (let i = 0; i < 10; i++) routes[`https://example.com/${i}`] = redirect(`https://example.com/${i + 1}`)
    const net = network(routes)
    const error = await failure(fetchPageText("https://example.com/0", net))
    expect(error.userMessage).toMatch(/redirects too many times/)
    expect(net.requests).toHaveLength(6)
  })

  it("allows exactly 5 redirects", async () => {
    const routes: Record<string, Route> = {}
    for (let i = 0; i < 5; i++) routes[`https://example.com/${i}`] = redirect(`https://example.com/${i + 1}`)
    routes["https://example.com/5"] = html("<p>Made it</p>")
    expect((await fetchPageText("https://example.com/0", network(routes))).text).toBe("Made it")
  })

  it("refuses bad addresses before touching the network", async () => {
    const net = network({})
    for (const url of [
      "ftp://example.com/",
      "http://localhost:3000/",
      "https://u:p@example.com/",
      "http://10.0.0.1/",
    ]) {
      await failure(fetchPageText(url, net))
    }
    expect(net.resolve).not.toHaveBeenCalled()
    expect(net.requests).toHaveLength(0)
  })

  it("explains names that don't exist", async () => {
    const error = await failure(fetchPageText("https://no-such-site.example.org/", network({})))
    expect(error.userMessage).toMatch(/couldn't find that website/)
  })

  it("explains error pages", async () => {
    const net = network({
      "https://example.com/gone": () => new Response("", { status: 404 }),
      "https://example.com/private": () => new Response("", { status: 403 }),
      "https://example.com/broken": () => new Response("", { status: 500 }),
    })
    expect((await failure(fetchPageText("https://example.com/gone", net))).userMessage).toMatch(
      /couldn't find that page/,
    )
    expect((await failure(fetchPageText("https://example.com/private", net))).userMessage).toMatch(/login/)
    expect((await failure(fetchPageText("https://example.com/broken", net))).userMessage).toMatch(/had a problem/)
  })

  it("refuses files that aren't web pages", async () => {
    const net = network({
      "https://example.com/a.pdf": () =>
        new Response("%PDF-1.4", {
          headers: { "content-type": "application/pdf" },
        }),
      "https://example.com/none": () => new Response("??"),
    })
    expect((await failure(fetchPageText("https://example.com/a.pdf", net))).userMessage).toMatch(/upload the file/)
    // A Response with a string body defaults to text/plain, so strip the header to test "no type".
    const noType = network({
      "https://example.com/none": () => {
        const res = new Response("??")
        res.headers.delete("content-type")
        return res
      },
    })
    await failure(fetchPageText("https://example.com/none", noType))
  })

  it("stops reading past 3 MB", async () => {
    let pulled = 0
    const chunk = new TextEncoder().encode("<p>" + "x".repeat(64 * 1024) + "</p>")
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += chunk.byteLength
        controller.enqueue(chunk)
      },
    })
    const net = network({
      "https://example.com/huge": () => new Response(endless, { headers: { "content-type": "text/html" } }),
    })
    const error = await failure(fetchPageText("https://example.com/huge", net))
    expect(error.userMessage).toMatch(/too large/)
    expect(pulled).toBeLessThan(MAX_PAGE_BYTES + 4 * chunk.byteLength)
  })

  it("refuses a page whose declared size is over 3 MB without reading it", async () => {
    const net = network({
      "https://example.com/big": html("<p>small</p>", {
        "content-length": String(MAX_PAGE_BYTES + 1),
      }),
    })
    expect((await failure(fetchPageText("https://example.com/big", net))).userMessage).toMatch(/too large/)
  })

  it("times out after 10 seconds", async () => {
    vi.useFakeTimers()
    try {
      const net = network({
        "https://example.com/slow": (init) =>
          new Promise<Response>((_, reject) => {
            init.signal?.addEventListener("abort", () => reject(init.signal?.reason))
          }),
      })
      const pending = failure(fetchPageText("https://example.com/slow", net))
      await vi.advanceTimersByTimeAsync(10_001)
      expect((await pending).userMessage).toMatch(/took too long/)
    } finally {
      vi.useRealTimers()
    }
  })

  it("counts a slow name lookup against the 10 seconds", async () => {
    vi.useFakeTimers()
    try {
      const net = network({})
      const resolve = () => new Promise<string[]>(() => {})
      const pending = failure(fetchPageText("https://example.com/", { ...net, resolve }))
      await vi.advanceTimersByTimeAsync(10_001)
      expect((await pending).userMessage).toMatch(/took too long/)
      expect(net.requests).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it("explains connection failures", async () => {
    const net = network({
      "https://example.com/": () => {
        throw new TypeError("fetch failed")
      },
    })
    expect((await failure(fetchPageText("https://example.com/", net))).userMessage).toMatch(/couldn't reach that page/)
  })

  it("says so when the page has no words", async () => {
    const net = network({
      "https://example.com/": html("<html><body><img src=a.png><script>x()</script></body></html>"),
    })
    expect((await failure(fetchPageText("https://example.com/", net))).userMessage).toBe(
      "That page has no text we can check.",
    )
  })

  it("decodes the page in its declared character set", async () => {
    const latin1 = Uint8Array.from([0x3c, 0x70, 0x3e, 0x43, 0x61, 0x66, 0xe9, 0x3c, 0x2f, 0x70, 0x3e]) // <p>Café</p>
    const net = network({
      "https://example.com/header": () =>
        new Response(latin1, {
          headers: { "content-type": "text/html; charset=iso-8859-1" },
        }),
      "https://example.com/meta": () =>
        new Response(new Uint8Array([...new TextEncoder().encode('<meta charset="windows-1252">'), ...latin1]), {
          headers: { "content-type": "text/html" },
        }),
    })
    expect((await fetchPageText("https://example.com/header", net)).text).toBe("Café")
    expect((await fetchPageText("https://example.com/meta", net)).text).toBe("Café")
  })
})
