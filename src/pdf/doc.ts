import type { Face, FamilySlug, FontSet } from './fonts'
import type { PageGeometry } from './page'
import { fmt } from './color'

export type PdfLink = {
  rect: [number, number, number, number]
  uri: string
  /** Filled in when the link is also a tagged structure element. */
  annotIndex?: number
}

export type PdfPage = {
  ops: string[]
  bg: string[]
  links: PdfLink[]
  nextMcid: number
}

/** A run of marked content on one page, referenced from the structure tree. */
export type MarkRef = {
  kind: 'mark'
  page: number
  mcid: number
}

export type ObjRef = {
  kind: 'annot'
  page: number
  link: number
}

export type StructElem = {
  kind: 'elem'
  type: string
  kids: StructKid[]
  alt?: string
  actual?: string
  lang?: string
  title?: string
  listNumbering?: string
}

export type StructKid = StructElem | MarkRef | ObjRef

export type PdfDoc = {
  pages: PdfPage[]
  page(i: number): PdfPage
  fonts: FontSet
  geo: PageGeometry
  /** The `Document` element every other structure element hangs from. */
  root: StructElem
  open: StructElem[]
  /** The element whose marked-content sequence is currently emitting, if any. */
  marked: StructElem | null
  markedPage: number
  /** Where each page's link list stood when the open element started drawing on it. */
  linkMarks: { page: number; from: number }[]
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
  fam: FamilySlug
  size: number
  color: string
  tc: number
  linkColor?: string
  face?: Face
}

export function newDoc(fonts: FontSet, geo: PageGeometry): PdfDoc {
  const root: StructElem = { kind: 'elem', type: 'Document', kids: [] }
  const doc: PdfDoc = {
    pages: [],
    page(i: number): PdfPage {
      while (doc.pages.length <= i) doc.pages.push({ ops: [], bg: [], links: [], nextMcid: 0 })
      const page = doc.pages[i]
      if (!page) throw new Error(`page ${i} missing`)
      return page
    },
    fonts,
    geo,
    root,
    open: [root],
    marked: null,
    markedPage: 0,
    linkMarks: [],
  }
  doc.page(0)
  return doc
}

function parentOf(doc: PdfDoc): StructElem {
  const top = doc.open[doc.open.length - 1]
  if (!top) throw new Error('structure stack underflow')
  return top
}

/** Opens a grouping element. Emits nothing; it only nests what follows. */
export function openElem(
  doc: PdfDoc,
  type: string,
  attrs: Partial<Omit<StructElem, 'kind' | 'type' | 'kids'>> = {},
): StructElem {
  const elem: StructElem = { kind: 'elem', type, kids: [], ...attrs }
  parentOf(doc).kids.push(elem)
  doc.open.push(elem)
  return elem
}

export function closeElem(doc: PdfDoc): void {
  if (doc.open.length > 1) doc.open.pop()
}

/** Drops an element that ended up with no content, so the tree has no empty leaves. */
export function discardIfEmpty(doc: PdfDoc, elem: StructElem): void {
  if (elem.kids.length) return
  const parent = parentOf(doc)
  const at = parent.kids.indexOf(elem)
  if (at !== -1) parent.kids.splice(at, 1)
}

function emitBegin(doc: PdfDoc, elem: StructElem, pageIndex: number): void {
  const page = doc.page(pageIndex)
  const mcid = page.nextMcid
  page.nextMcid += 1
  page.ops.push(`/${elem.type} << /MCID ${mcid} >> BDC`)
  elem.kids.push({ kind: 'mark', page: pageIndex, mcid })
}

/** Starts the marked-content run that carries `elem`'s drawing operators. */
export function beginContent(doc: PdfDoc, elem: StructElem, pageIndex: number): void {
  if (doc.marked) endContent(doc)
  doc.marked = elem
  doc.markedPage = pageIndex
  doc.linkMarks = [{ page: pageIndex, from: doc.page(pageIndex).links.length }]
  emitBegin(doc, elem, pageIndex)
}

/**
 * Every URI annotation drawn inside the element becomes a `Link` child holding an
 * object reference, which is what makes the annotation reachable from the tag tree.
 */
function attachLinks(doc: PdfDoc, elem: StructElem): void {
  doc.linkMarks.forEach(mark => {
    const page = doc.page(mark.page)
    for (let i = mark.from; i < page.links.length; i++) {
      elem.kids.push({
        kind: 'elem',
        type: 'Link',
        alt: page.links[i]?.uri,
        kids: [{ kind: 'annot', page: mark.page, link: i }],
      })
    }
  })
  doc.linkMarks = []
}

export function endContent(doc: PdfDoc): void {
  if (!doc.marked) return
  doc.page(doc.markedPage).ops.push('EMC')
  attachLinks(doc, doc.marked)
  doc.marked = null
}

/**
 * Re-opens the current marked content on a new page. A structure element that flows
 * across a page break owns one marked-content run per page it touches.
 */
function continueMark(doc: PdfDoc, pageIndex: number): void {
  const elem = doc.marked
  if (!elem) return
  doc.page(doc.markedPage).ops.push('EMC')
  doc.markedPage = pageIndex
  doc.linkMarks.push({ page: pageIndex, from: doc.page(pageIndex).links.length })
  emitBegin(doc, elem, pageIndex)
}

/** Advances the column to a new page when `height` will not fit. */
export function ensure(doc: PdfDoc, col: Column, height: number): boolean {
  if (col.y - height >= doc.geo.mb) return false
  col.page += 1
  doc.page(col.page)
  col.y = doc.geo.topY
  if (doc.marked) continueMark(doc, col.page)
  return true
}

/** Decoration carries no meaning, so it is marked as an artifact and skipped by readers. */
export function fillRect(
  target: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  target.push(`/Artifact BMC ${color} rg ${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re f EMC`)
}
