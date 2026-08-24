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
            while (doc.pages.length <= i)
                doc.pages.push({ ops: [], bg: [], links: [], nextMcid: 0 })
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
        linkMarks: []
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
    attrs: Partial<Omit<StructElem, 'kind' | 'type' | 'kids'>> = {}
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
                kids: [{ kind: 'annot', page: mark.page, link: i }]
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

/** Moves the column to the top of a fresh page, unless it is already there. */
export function pageBreak(doc: PdfDoc, col: Column): void {
    if (col.y >= doc.geo.topY) return
    col.page += 1
    doc.page(col.page)
    col.y = doc.geo.topY
    if (doc.marked) continueMark(doc, col.page)
}

type PageMark = {
    ops: number
    bg: number
    links: number
    nextMcid: number
}

type Snapshot = {
    pages: PageMark[]
    kids: number[]
    marked: StructElem | null
    markedPage: number
    linkMarks: { page: number; from: number }[]
    colY: number
    colPage: number
}

function snapshot(doc: PdfDoc, col: Column): Snapshot {
    return {
        pages: doc.pages.map(page => ({
            ops: page.ops.length,
            bg: page.bg.length,
            links: page.links.length,
            nextMcid: page.nextMcid
        })),
        kids: doc.open.map(elem => elem.kids.length),
        marked: doc.marked,
        markedPage: doc.markedPage,
        linkMarks: doc.linkMarks.slice(),
        colY: col.y,
        colPage: col.page
    }
}

/**
 * Undoes everything drawn since `snap`. Drawing only ever appends — to page operator
 * lists, to link lists, and to the kids of the elements open at the time — so truncating
 * each of those back to its recorded length is a complete rollback.
 */
function restore(doc: PdfDoc, col: Column, snap: Snapshot): void {
    doc.pages.length = snap.pages.length
    snap.pages.forEach((mark, i) => {
        const page = doc.pages[i]
        if (!page) return
        page.ops.length = mark.ops
        page.bg.length = mark.bg
        page.links.length = mark.links
        page.nextMcid = mark.nextMcid
    })
    doc.open.length = snap.kids.length
    snap.kids.forEach((count, i) => {
        const elem = doc.open[i]
        if (elem) elem.kids.length = count
    })
    doc.marked = snap.marked
    doc.markedPage = snap.markedPage
    doc.linkMarks = snap.linkMarks.slice()
    col.y = snap.colY
    col.page = snap.colPage
}

/**
 * Draws a block that must not straddle a page break. The block is drawn in place first;
 * if that crossed onto a new page while the block had not started at the top of one, the
 * attempt is rolled back and the block is drawn again from a fresh page. A block taller
 * than a page still splits — there is nowhere else for it to go.
 */
export function keepTogether(doc: PdfDoc, col: Column, draw: () => void): void {
    const atTop = col.y >= doc.geo.topY
    const snap = snapshot(doc, col)
    draw()
    if (atTop || col.page === snap.colPage) return
    restore(doc, col, snap)
    pageBreak(doc, col)
    draw()
}

/** Decoration carries no meaning, so it is marked as an artifact and skipped by readers. */
export function fillRect(
    target: string[],
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
): void {
    target.push(`/Artifact BMC ${color} rg ${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re f EMC`)
}
