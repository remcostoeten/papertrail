import { fmt } from './color'
import { ensure, fillRect } from './doc'
import type { Column, PdfDoc, PdfPage, TextBase } from './doc'
import { pdfEscape, toWin } from './encoding'
import { fontName, styleIndex, textWidth } from './metrics'
import type { PdfFamily, StyleIndex } from './metrics'

export type Align = 'left' | 'right'

export type Part = {
  win: string
  space: boolean
  fam: PdfFamily
  si: StyleIndex
  size: number
  color: string
  tc: number
  underline: boolean
  href: string | null
  width: number
}

export type Run = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  href?: string | null
}

export type Line = {
  parts: Part[]
  width: number
}

type PartExtra = {
  underline?: boolean
  href?: string | null
  color?: string
}

export function emitPart(page: PdfPage, x: number, baseline: number, part: Part): void {
  page.ops.push(
    `BT /${fontName(part.fam, part.si)} ${fmt(part.size)} Tf ` +
      `${part.color} rg ${fmt(part.tc)} Tc 1 0 0 1 ` +
      `${fmt(x)} ${fmt(baseline)} Tm (${pdfEscape(part.win)}) Tj ET`,
  )
  if (part.underline) {
    fillRect(
      page.ops,
      x,
      baseline - part.size * 0.13,
      part.width,
      Math.max(0.4, part.size * 0.045),
      part.color,
    )
  }
  if (part.href) {
    page.links.push({
      rect: [x, baseline - part.size * 0.25, x + part.width, baseline + part.size * 0.85],
      uri: part.href,
    })
  }
}

export function makePart(text: string, base: TextBase, si: StyleIndex, extra?: PartExtra): Part {
  const win = toWin(text)
  const part: Part = {
    win,
    space: /^\s+$/.test(text),
    fam: base.fam,
    si,
    size: base.size,
    color: extra?.color ?? base.color,
    tc: base.tc,
    underline: extra?.underline ?? false,
    href: extra?.href ?? null,
    width: 0,
  }
  part.width = textWidth(win, part.fam, part.si, part.size, part.tc)
  return part
}

export function makeParts(runs: Run[], base: TextBase): Part[] {
  const out: Part[] = []
  runs.forEach(run => {
    const si = styleIndex(!!run.bold, !!run.italic)
    run.text.split(/(\s+)/).forEach(chunk => {
      if (!chunk) return
      out.push(
        makePart(chunk, base, si, {
          underline: !!(run.underline || run.href),
          href: run.href ?? null,
          color: run.href && base.linkColor ? base.linkColor : base.color,
        }),
      )
    })
  })
  return out
}

export function splitLongPart(part: Part, maxWidth: number): Part[] {
  const pieces: string[] = []
  let buffer = ''
  for (let i = 0; i < part.win.length; i++) {
    const next = buffer + part.win.charAt(i)
    if (buffer && textWidth(next, part.fam, part.si, part.size, part.tc) > maxWidth) {
      pieces.push(buffer)
      buffer = part.win.charAt(i)
    } else {
      buffer = next
    }
  }
  if (buffer) pieces.push(buffer)

  return pieces.map(text =>
    makePart(text, { fam: part.fam, size: part.size, color: part.color, tc: part.tc }, part.si, {
      underline: part.underline,
      href: part.href,
    }),
  )
}

export function wrapParts(parts: Part[], maxWidth: number): Line[] {
  const lines: Line[] = []
  let line: Part[] = []
  let width = 0

  function flush(): void {
    while (line.length && line[line.length - 1]?.space) {
      width -= line[line.length - 1]?.width ?? 0
      line.pop()
    }
    if (line.length) lines.push({ parts: line, width })
    line = []
    width = 0
  }

  parts.forEach(part => {
    if (part.space) {
      if (!line.length) return
      line.push(part)
      width += part.width
      return
    }
    const queue = part.width > maxWidth ? splitLongPart(part, maxWidth) : [part]
    queue.forEach(piece => {
      if (width + piece.width > maxWidth && line.length) flush()
      line.push(piece)
      width += piece.width
    })
  })
  flush()
  return lines
}

export function drawLine(
  page: PdfPage,
  x: number,
  top: number,
  lineHeight: number,
  size: number,
  parts: Part[],
  align: Align | undefined,
  maxWidth: number,
  lineWidth: number,
): void {
  let cursor = align === 'right' ? x + maxWidth - lineWidth : x
  const baseline = top - (lineHeight - size) / 2 - size * 0.78
  parts.forEach(part => {
    if (!part.space) emitPart(page, cursor, baseline, part)
    cursor += part.width
  })
}

export function flowLines(
  doc: PdfDoc,
  col: Column,
  lines: Line[],
  lineHeight: number,
  size: number,
  indent?: number,
  align?: Align,
): void {
  lines.forEach(line => {
    ensure(doc, col, lineHeight)
    drawLine(
      doc.page(col.page),
      col.x + (indent ?? 0),
      col.y,
      lineHeight,
      size,
      line.parts,
      align,
      col.w - (indent ?? 0),
      line.width,
    )
    col.y -= lineHeight
  })
}

export type FlowTextOptions = {
  leading?: number
  indent?: number
  align?: Align
}

export function flowText(
  doc: PdfDoc,
  col: Column,
  text: string,
  base: TextBase,
  opts: FlowTextOptions = {},
): void {
  if (!String(text || '').trim()) return
  const lineHeight = base.size * (opts.leading ?? 1.35)
  const lines = wrapParts(makeParts([{ text: String(text) }], base), col.w - (opts.indent ?? 0))
  flowLines(doc, col, lines, lineHeight, base.size, opts.indent, opts.align)
}
