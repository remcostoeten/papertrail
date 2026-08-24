import { hasInlineMarkup, safeHref, toRichHtml } from '@/shared/sanitize'
import { beginContent, closeElem, endContent, ensure, openElem } from './doc'
import type { Column, PdfDoc, TextBase } from './doc'
import { drawLine, makePart, makeParts, wrapParts } from './text'
import type { Run } from './text'

type BlockType = 'p' | 'li'

export type RichBlock = {
    type: BlockType
    level: number
    marker: string
    ordered: boolean
    runs: Run[]
}

type WalkState = {
    b: boolean
    i: boolean
    u: boolean
    href: string | null
    level: number
}

export function parseRich(html: string): RichBlock[] {
    const host = document.createElement('div')
    host.innerHTML = toRichHtml(html)

    const blocks: RichBlock[] = []
    let current: RichBlock | null = null

    function open(type: BlockType, level: number, marker = '', ordered = false): void {
        current = { type, level, marker, ordered, runs: [] }
        blocks.push(current)
    }

    function addRun(text: string, st: WalkState): void {
        if (!text) return
        if (!current) open('p', st.level)
        current?.runs.push({ text, bold: st.b, italic: st.i, underline: st.u, href: st.href })
    }

    function walk(node: Node, st: WalkState): void {
        Array.from(node.childNodes).forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) {
                addRun((child.nodeValue ?? '').replace(/\s+/g, ' '), st)
                return
            }
            if (child.nodeType !== Node.ELEMENT_NODE) return

            const element = child as Element
            const tag = element.tagName

            if (tag === 'BR') {
                open('p', st.level)
                return
            }

            if (tag === 'UL' || tag === 'OL') {
                const ordered = tag === 'OL'
                let n = 0
                Array.from(element.children).forEach(li => {
                    if (li.tagName !== 'LI') return
                    n += 1
                    open('li', st.level + 1, ordered ? `${n}.` : '•', ordered)
                    walk(li, { b: st.b, i: st.i, u: st.u, href: st.href, level: st.level + 1 })
                })
                current = null
                return
            }

            if (tag === 'P' || tag === 'DIV') {
                open('p', st.level)
                walk(element, st)
                current = null
                return
            }

            walk(element, {
                b: st.b || tag === 'B' || tag === 'STRONG',
                i: st.i || tag === 'I' || tag === 'EM',
                u: st.u || tag === 'U',
                href: st.href || (tag === 'A' ? safeHref(element.getAttribute('href')) : null),
                level: st.level
            })
        })
    }

    walk(host, { b: false, i: false, u: false, href: null, level: 0 })
    return blocks.filter(b => b.runs.some(r => r.text.trim()))
}

/**
 * The runs of a one-line field: its inline bold / italic / underline / link markup laid over
 * the style the template gives the field, so a plain value is exactly the single run it was.
 */
export function inlineRuns(text: string, base: Omit<Run, 'text'> = {}): Run[] {
    if (!hasInlineMarkup(text)) return [{ ...base, text }]
    const runs: Run[] = []
    parseRich(text).forEach((block, i) => {
        if (i) runs.push({ ...base, text: ' ' })
        block.runs.forEach(run => {
            runs.push({
                ...base,
                text: run.text,
                bold: base.bold || run.bold,
                italic: base.italic || run.italic,
                underline: base.underline || run.underline,
                href: run.href ?? base.href ?? null
            })
        })
    })
    return runs
}

function plainText(block: RichBlock): string {
    return block.runs
        .map(run => run.text)
        .join('')
        .trim()
}

/**
 * Draws parsed rich text and tags it: paragraphs become `P`, bullet runs become a
 * `L` / `LI` / `LBody` group with the marker itself carried as a `Lbl`.
 */
export function flowRich(
    doc: PdfDoc,
    col: Column,
    html: string,
    base: TextBase,
    gap: number
): void {
    const blocks = parseRich(html)
    const lineHeight = base.size * 1.4
    let listOpen = false

    function closeList(): void {
        if (!listOpen) return
        closeElem(doc)
        listOpen = false
    }

    blocks.forEach((block, i) => {
        if (i) col.y -= gap
        const indent = block.level * base.size * 1.1
        const bulletGap = block.type === 'li' ? base.size * 0.85 : 0
        const lines = wrapParts(doc, makeParts(doc, block.runs, base), col.w - indent - bulletGap)
        if (!lines.length) return

        let body
        if (block.type === 'li') {
            if (!listOpen) {
                openElem(
                    doc,
                    'L',
                    block.ordered ? { listNumbering: 'Decimal' } : { listNumbering: 'Disc' }
                )
                listOpen = true
            }
            openElem(doc, 'LI')
            body = openElem(doc, 'LBody', { actual: plainText(block) })
        } else {
            closeList()
            body = openElem(doc, 'P', { actual: plainText(block) })
        }

        ensure(doc, col, lineHeight)
        beginContent(doc, body, col.page)

        lines.forEach((line, li) => {
            ensure(doc, col, lineHeight)
            const page = doc.page(col.page)
            if (li === 0 && block.marker) {
                const marker = makePart(doc, block.marker, base, 0)
                drawLine(
                    page,
                    col.x + indent,
                    col.y,
                    lineHeight,
                    base.size,
                    [marker],
                    'left',
                    bulletGap,
                    marker.width
                )
            }
            drawLine(
                page,
                col.x + indent + bulletGap,
                col.y,
                lineHeight,
                base.size,
                line.parts,
                'left',
                col.w,
                line.width
            )
            col.y -= lineHeight
        })

        endContent(doc)
        if (block.type === 'li') {
            closeElem(doc)
            closeElem(doc)
        } else {
            closeElem(doc)
        }
    })

    closeList()
}
