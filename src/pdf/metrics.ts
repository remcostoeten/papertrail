import type { FontKey } from '@/types'
import { AFM_WIDTHS, FIRST_CHAR } from './afm-widths'
import type { PdfFontKey } from './afm-widths'

export type PdfFamily = 'times' | 'helv'
export type StyleIndex = 0 | 1 | 2 | 3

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

/** Per-character advance widths at 1000 units/em, indexed by WinAnsi code. */
export function fontWidths(fam: PdfFamily, si: StyleIndex): readonly number[] {
  return AFM_WIDTHS[`${fam}${si}` as PdfFontKey]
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
  for (let i = 0; i < win.length; i++) total += widths[win.charCodeAt(i) - FIRST_CHAR] || 500
  return (total * size) / 1000 + (tracking ?? 0) * win.length
}
