import { noop } from '@/shared/noop'
import { ContentReader, IDENTITY } from './content'
import { PdfDocument } from './document'
import { itemsToParagraphs } from './layout'
import { isName, isStream, isString, stringText } from './objects'
import type { PlacedItem } from './layout'
import type { PdfDict } from './objects'
import type { DocParagraph } from '../types'

const LETTER = [0, 0, 612, 792]

type Link = { left: number; right: number; top: number; bottom: number; href: string }

function boxOf(doc: PdfDocument, page: PdfDict): number[] {
    const raw = doc.resolve(page.get('MediaBox') ?? null)
    if (!Array.isArray(raw) || raw.length < 4) return LETTER
    const values = raw.map(entry => doc.number(entry, 0))
    const box = [
        Math.min(values[0] ?? 0, values[2] ?? 0),
        Math.min(values[1] ?? 0, values[3] ?? 0),
        Math.max(values[0] ?? 0, values[2] ?? 0),
        Math.max(values[1] ?? 0, values[3] ?? 0)
    ]
    return box[2] === box[0] || box[3] === box[1] ? LETTER : box
}

/** Page space to reading space: y grows downward, and `/Rotate` is folded in. */
function placer(box: number[], rotate: number): (x: number, y: number) => [number, number] {
    const [x0 = 0, y0 = 0, x1 = 612, y1 = 792] = box
    const turn = (((Math.round(rotate / 90) * 90) % 360) + 360) % 360
    if (turn === 90) return (x, y) => [y - y0, x - x0]
    if (turn === 180) return (x, y) => [x1 - x, y - y0]
    if (turn === 270) return (x, y) => [y1 - y, x1 - x]
    return (x, y) => [x - x0, y1 - y]
}

async function contentOf(doc: PdfDocument, page: PdfDict): Promise<Uint8Array> {
    const contents = doc.resolve(page.get('Contents') ?? null)
    const list = Array.isArray(contents) ? contents : [contents]
    const parts: Uint8Array[] = []

    for (const entry of list) {
        const stream = doc.resolve(entry)
        if (!isStream(stream)) continue
        try {
            parts.push(await doc.streamData(stream))
            parts.push(new Uint8Array([10]))
        } catch {
            noop()
        }
    }

    const total = parts.reduce((sum, part) => sum + part.length, 0)
    const out = new Uint8Array(total)
    let at = 0
    parts.forEach(part => {
        out.set(part, at)
        at += part.length
    })
    return out
}

function uriOf(doc: PdfDocument, annot: PdfDict): string {
    const action = doc.dict(annot.get('A') ?? null)
    const uri = doc.resolve(action?.get('URI') ?? null)
    return isString(uri) ? stringText(uri) : ''
}

function linksOf(
    doc: PdfDocument,
    page: PdfDict,
    place: (x: number, y: number) => [number, number]
): Link[] {
    const annots = doc.resolve(page.get('Annots') ?? null)
    if (!Array.isArray(annots)) return []

    const links: Link[] = []
    annots.forEach(entry => {
        const annot = doc.dict(entry)
        if (!annot || !isName(doc.resolve(annot.get('Subtype') ?? null), 'Link')) return
        const href = uriOf(doc, annot)
        if (!href) return
        const rect = doc.resolve(annot.get('Rect') ?? null)
        if (!Array.isArray(rect) || rect.length < 4) return
        const values = rect.map(value => doc.number(value, 0))
        const [ax, ay] = place(values[0] ?? 0, values[1] ?? 0)
        const [bx, by] = place(values[2] ?? 0, values[3] ?? 0)
        links.push({
            left: Math.min(ax, bx),
            right: Math.max(ax, bx),
            top: Math.min(ay, by),
            bottom: Math.max(ay, by),
            href
        })
    })
    return links
}

function linkAt(links: Link[], x: number, y: number): string {
    const hit = links.find(
        link =>
            x >= link.left - 1 && x <= link.right + 1 && y >= link.top - 1 && y <= link.bottom + 1
    )
    return hit?.href ?? ''
}

async function readPage(doc: PdfDocument, page: PdfDict): Promise<[PlacedItem[], number]> {
    const reader = new ContentReader(doc)
    const resources = doc.dict(page.get('Resources') ?? null)
    const data = await contentOf(doc, page)
    if (data.length) await reader.run(data, resources, IDENTITY)

    const place = placer(boxOf(doc, page), doc.number(page.get('Rotate') ?? null, 0))
    const links = linksOf(doc, page, place)

    const placed = reader.items.map(item => {
        const [x, y] = place(item.x, item.y)
        const [xEnd] = place(item.xEnd, item.y)
        const href = linkAt(links, x, y - item.size * 0.4)
        return {
            ...item,
            x: Math.min(x, xEnd),
            xEnd: Math.max(x, xEnd),
            y,
            ...(href ? { href } : {})
        }
    })
    return [placed, reader.opaqueGlyphs]
}

export type PdfText = {
    blocks: DocParagraph[]
    warnings: string[]
}

/**
 * Reads the text of a PDF along with enough of its geometry to recover lines, columns,
 * bullets and headings. Nothing else survives: a PDF records where glyphs were painted,
 * not what they meant, so every structural claim below is inferred.
 */
export async function readPdfText(buffer: ArrayBuffer): Promise<PdfText> {
    const doc = await PdfDocument.open(buffer)
    if (doc.encrypted) {
        throw new Error(
            'This PDF is encrypted, so its text cannot be read. Open it in a PDF viewer and re-save or print it to a new PDF, then import that.'
        )
    }

    const pages = doc.pages()
    if (!pages.length) throw new Error('This file has no readable pages — it may not be a PDF.')

    const warnings: string[] = []
    const placed: PlacedItem[][] = []
    let opaque = 0
    let glyphs = 0

    for (const page of pages.slice(0, 20)) {
        const [items, unreadable] = await readPage(doc, page)
        placed.push(items)
        opaque += unreadable
        glyphs += items.reduce((sum, item) => sum + item.text.length, 0)
    }
    if (pages.length > 20)
        warnings.push(`Only the first 20 of ${String(pages.length)} pages were read.`)

    const { blocks, headingCount } = itemsToParagraphs(placed)
    if (!blocks.length) {
        throw new Error(
            'No text could be read from this PDF. If it is a scan or an image export, it holds pictures of words rather than words.'
        )
    }

    if (opaque > glyphs * 0.05) {
        warnings.push(
            'Some of this PDF’s fonts carry no character map, so parts of the text could not be recovered.'
        )
    }
    if (!headingCount) {
        warnings.push('No section headings stood out, so the text came in with little structure.')
    }
    warnings.push('Imported from a PDF: layout and styling are not recoverable, only the wording.')

    return { blocks, warnings }
}
