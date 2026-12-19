// Builds small, valid PDFs for tests: each page is a list of text lines, or null for a page
// with no selectable text (what a scanned page looks like to a text extractor).

const escape = (s: string) => s.replace(/([\\()])/g, "\\$1")

export function makePdf(pages: (string[] | null)[]): Uint8Array {
  const objects: string[] = []
  const add = (body: string) => objects.push(body) // object number = index + 1

  add("<< /Type /Catalog /Pages 2 0 R >>")
  add("") // pages, filled in below
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
  const kids: number[] = []
  for (const lines of pages) {
    const stream = lines
      ? `BT /F1 12 Tf 16 TL 72 720 Td ${lines.map((l) => `(${escape(l)}) Tj T*`).join(" ")} ET`
      : "0.9 g 72 72 468 648 re f" // a grey box: marks on the page, but no text
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    const content = objects.length
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R >>`,
    )
    kids.push(objects.length)
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`

  let out = "%PDF-1.4\n"
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(out)
}
