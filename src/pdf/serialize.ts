import { fmt } from './color'
import type { PdfDoc } from './doc'
import { pdfEscape, toWin } from './encoding'
import { BASE_NAMES, FONT_ORDER, fontName, fontWidths } from './metrics'
import type { PdfFamily, StyleIndex } from './metrics'
import { PAGE } from './page'
import type { PdfPhoto } from './photo'

function splitFontKey(key: string): { fam: PdfFamily; si: StyleIndex } {
  return {
    fam: key.slice(0, -1) as PdfFamily,
    si: Number(key.slice(-1)) as StyleIndex,
  }
}

export function serializePdf(doc: PdfDoc, photo: PdfPhoto | null, title: string): string {
  const bodies: string[] = []
  const catalogNum = 1
  const pagesNum = 2
  let next = 3

  const fontNums = FONT_ORDER.map(() => next++)
  const imageNum = photo ? next++ : 0
  const pageNums: number[] = []
  const contentNums: number[] = []
  const annotNums: number[][] = []

  doc.pages.forEach(page => {
    pageNums.push(next++)
    contentNums.push(next++)
    annotNums.push(page.links.map(() => next++))
  })

  function put(num: number | undefined, content: string): void {
    if (num === undefined) return
    bodies[num] = content
  }

  put(catalogNum, `<< /Type /Catalog /Pages ${pagesNum} 0 R >>`)
  put(
    pagesNum,
    `<< /Type /Pages /Count ${doc.pages.length} /Kids [${pageNums
      .map(n => `${n} 0 R`)
      .join(' ')}] >>`,
  )

  FONT_ORDER.forEach((key, i) => {
    const { fam, si } = splitFontKey(key)
    const widths = fontWidths(fam, si).slice(32, 256).join(' ')
    put(
      fontNums[i],
      `<< /Type /Font /Subtype /Type1 /BaseFont /${BASE_NAMES[fam][si]}` +
        ` /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [${widths}] >>`,
    )
  })

  if (photo) {
    put(
      imageNum,
      `<< /Type /XObject /Subtype /Image /Width ${photo.w} /Height ${photo.h}` +
        ` /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${photo.bytes.length}` +
        ` >>\nstream\n${photo.bytes}\nendstream`,
    )
  }

  const fontRes = FONT_ORDER.map((key, i) => {
    const { fam, si } = splitFontKey(key)
    return `/${fontName(fam, si)} ${fontNums[i]} 0 R`
  }).join(' ')

  doc.pages.forEach((page, i) => {
    const annots = annotNums[i] ?? []
    page.links.forEach((link, li) => {
      put(
        annots[li],
        `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${link.rect
          .map(fmt)
          .join(' ')}] /A << /S /URI /URI (${pdfEscape(toWin(link.uri))}) >> >>`,
      )
    })

    put(
      pageNums[i],
      `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${fmt(PAGE.w)} ${fmt(PAGE.h)}]` +
        ` /Resources << /Font << ${fontRes} >>` +
        (photo ? ` /XObject << /Im0 ${imageNum} 0 R >>` : '') +
        ` >> /Contents ${contentNums[i]} 0 R` +
        (annots.length ? ` /Annots [${annots.map(n => `${n} 0 R`).join(' ')}]` : '') +
        ' >>',
    )

    const stream = page.ops.join('\n')
    put(contentNums[i], `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })

  let out = '%PDF-1.4\n%âãÏÓ\n'
  const offsets: number[] = []
  for (let num = 1; num < next; num++) {
    offsets[num] = out.length
    out += `${num} 0 obj\n${bodies[num] ?? '<< >>'}\nendobj\n`
  }

  const xref = out.length
  out += `xref\n0 ${next}\n0000000000 65535 f \n`
  for (let n = 1; n < next; n++) {
    out += `${`0000000000${offsets[n]}`.slice(-10)} 00000 n \n`
  }
  out +=
    `trailer\n<< /Size ${next} /Root ${catalogNum} 0 R /Info << /Title (` +
    `${pdfEscape(toWin(title || 'Resume'))}) /Producer (Papertrail) >> >>\nstartxref\n${xref}\n%%EOF`

  return out
}
