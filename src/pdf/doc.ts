import { PAGE, TOP_Y } from './page'
import { fmt } from './color'
import type { PdfFamily } from './metrics'

export type PdfLink = {
  x: number
  y: number
  w: number
  h: number
  href: string
}

export type PdfPage = {
  ops: string[]
  bg: string[]
  links: PdfLink[]
}

export type PdfDoc = {
  pages: PdfPage[]
  page(i: number): PdfPage
}

/** A flowing column: which page it is on, and the current baseline cursor. */
export type Column = {
  page: number
  x: number
  y: number
  w: number
}

/** Text style carried through wrapping and drawing. */
export type TextBase = {
  fam: PdfFamily
  size: number
  color: string
  tc: number
  linkColor?: string
}

export function newDoc(): PdfDoc {
  const doc: PdfDoc = {
    pages: [],
    page(i: number): PdfPage {
      while (doc.pages.length <= i) doc.pages.push({ ops: [], bg: [], links: [] })
      const page = doc.pages[i]
      if (!page) throw new Error(`page ${i} missing`)
      return page
    },
  }
  doc.page(0)
  return doc
}

/** Advances the column to a new page when `height` will not fit. */
export function ensure(doc: PdfDoc, col: Column, height: number): boolean {
  if (col.y - height >= PAGE.mb) return false
  col.page += 1
  doc.page(col.page)
  col.y = TOP_Y
  return true
}

export function fillRect(
  target: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  target.push(`${color} rg ${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re f`)
}
