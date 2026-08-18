import type { FontKey } from '@/types'
import { winChar } from './encoding'

export type PdfFamily = 'times' | 'helv'
export type StyleIndex = 0 | 1 | 2 | 3

/** Local stacks chosen to metric-match the base-14 fonts we reference in the PDF. */
const FONT_STACKS: Record<PdfFamily, string> = {
  times: '"Times New Roman","Liberation Serif","Nimbus Roman",serif',
  helv: '"Arial","Liberation Sans","Helvetica",sans-serif',
}

export const BASE_NAMES: Record<PdfFamily, [string, string, string, string]> = {
  times: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'],
  helv: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'],
}

export const FONT_ORDER = [
  'times0',
  'times1',
  'times2',
  'times3',
  'helv0',
  'helv1',
  'helv2',
  'helv3',
] as const

export const PDF_FAMS: Record<FontKey, { head: PdfFamily; body: PdfFamily }> = {
  serif: { head: 'times', body: 'times' },
  sans: { head: 'helv', body: 'helv' },
  mix: { head: 'times', body: 'helv' },
}

export function styleIndex(bold: boolean, italic: boolean): StyleIndex {
  return ((bold ? 1 : 0) + (italic ? 2 : 0)) as StyleIndex
}

export function fontName(fam: PdfFamily, si: StyleIndex): string {
  const key: string = `${fam}${si}`
  return `F${(FONT_ORDER as readonly string[]).indexOf(key) + 1}`
}

const widthCache: Record<string, number[]> = {}

/** Per-character advance widths at 1000 units/em, measured with canvas. */
export function fontWidths(fam: PdfFamily, si: StyleIndex): number[] {
  const key = `${fam}${si}`
  const cached = widthCache[key]
  if (cached) return cached

  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) throw new Error('canvas 2d context unavailable')
  ctx.font = `${si & 2 ? 'italic ' : ''}${si & 1 ? 'bold ' : ''}1000px ${FONT_STACKS[fam]}`

  const widths = new Array<number>(256).fill(0)
  for (let c = 32; c < 256; c++) {
    widths[c] = Math.round(ctx.measureText(winChar(c)).width) || 0
  }
  widthCache[key] = widths
  return widths
}

export function textWidth(
  win: string,
  fam: PdfFamily,
  si: StyleIndex,
  size: number,
  tracking?: number,
): number {
  const widths = fontWidths(fam, si)
  let total = 0
  for (let i = 0; i < win.length; i++) total += widths[win.charCodeAt(i)] || 500
  return (total * size) / 1000 + (tracking ?? 0) * win.length
}
