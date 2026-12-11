import { inlineText } from '@/shared/sanitize'
import type { Personal, Resume } from '@/core/types'
import { totalWidth } from './build-context'
import type { BuildContext, Cell } from './build-context'
import { rgbOf } from './color'
import { beginContent, closeElem, discardIfEmpty, endContent, ensure, openElem } from './doc'
import type { Column } from './doc'
import { drawImageCover } from './graphics'
import type { PdfPhoto } from './photo'
import { inlineRuns } from './rich'
import { drawLine, flowLines, makeParts, wrapParts } from './text'
import type { Align } from './text'

const STANDARD_LABELS = new Set([
    'email',
    'phone',
    'location',
    'website',
    'linkedin',
    'github',
    'extra',
    ''
])

export function contactLines(p: Personal): string[] {
    return p.contacts
        .filter(c => c.value)
        .map(c => {
            const key = c.label.trim().toLowerCase()
            return STANDARD_LABELS.has(key) ? c.value : `${c.label.trim()}: ${c.value}`
        })
}

export function drawContacts(
    ctx: BuildContext,
    col: Column,
    contacts: string[],
    stacked: boolean,
    align: Align = 'left'
): void {
    const { doc, st, em, head, ink, muted, tagged } = ctx
    const base = head(em * 0.82, st.contactInk ? ink : muted)
    const lineHeight = base.size * 1.5

    if (stacked) {
        contacts.forEach(text => {
            tagged(col, 'P', { actual: inlineText(text) }, () => {
                const lines = wrapParts(doc, makeParts(doc, inlineRuns(text), base), col.w)
                flowLines(doc, col, lines, lineHeight, base.size, 0, align)
            })
        })
        return
    }

    const gap = em * 1.1
    let row: Cell[] = []
    let rowWidth = 0
    let rowText: string[] = []

    function flushRow(): void {
        if (!row.length) return
        const cells = row
        const label = rowText.join(' · ')
        const used = rowWidth
        row = []
        rowWidth = 0
        rowText = []
        tagged(col, 'P', { actual: label }, () => {
            ensure(doc, col, lineHeight)
            const page = doc.page(col.page)
            let x = col.x
            if (align === 'center') x += (col.w - used) / 2
            else if (align === 'right') x += col.w - used
            cells.forEach(item => {
                drawLine(
                    page,
                    x,
                    col.y,
                    lineHeight,
                    base.size,
                    item.parts,
                    'left',
                    item.width,
                    item.width
                )
                x += item.width + gap
            })
            col.y -= lineHeight
        })
    }

    contacts.forEach(text => {
        const parts = makeParts(doc, inlineRuns(text), base)
        const width = totalWidth(parts)
        if (row.length && rowWidth + gap + width > col.w) flushRow()
        row.push({ parts, width })
        rowText.push(inlineText(text))
        rowWidth += (row.length > 1 ? gap : 0) + width
    })
    flushRow()
}

export function drawHeader(
    ctx: BuildContext,
    state: Resume,
    photo: PdfPhoto | null,
    contacts: string[],
    displayName: string
): Column {
    const { doc, geo, st, fams, em, ink, nameColor, body, head, tagged } = ctx
    const photoPos = state.settings.photoPos ?? 'right'
    const withPhoto = photo && st.photo && st.layout !== 'sidebar'
    const headAlign: Align = withPhoto && photoPos === 'center' ? 'center' : st.headAlign
    const p = state.personal

    const headerCol: Column = { x: geo.ml, w: geo.contentW, y: geo.topY, page: 0 }
    const photoBox = em * 5.5
    const photoTop = geo.topY
    if (withPhoto && photoPos === 'center') {
        headerCol.y -= photoBox + em * 0.8
    } else if (withPhoto) {
        headerCol.w = geo.contentW - photoBox - em * 1.5
        if (photoPos === 'left') headerCol.x = geo.ml + photoBox + em * 1.5
    }

    if (st.headerSplit !== 1) headerCol.w = geo.contentW * st.headerSplit

    const headerElem = openElem(doc, 'Sect', { title: 'Header' })
    const nameBase = head(em * st.nameScale, nameColor)
    const headerTop = headerCol.y

    tagged(headerCol, 'H1', { actual: inlineText(displayName) }, () => {
        const nameLines = wrapParts(
            doc,
            makeParts(doc, inlineRuns(displayName, { bold: true }), nameBase),
            headerCol.w
        )
        flowLines(doc, headerCol, nameLines, nameBase.size * 1.12, nameBase.size, 0, headAlign)
    })

    if (p.title) {
        headerCol.y -= em * st.titleGap
        const titleBase = body(em * 1.05, st.titleMuted ? rgbOf('#444444') : ink)
        if (st.titleStrong) titleBase.fam = fams.head
        tagged(headerCol, 'P', { actual: inlineText(p.title) }, () => {
            const runs = inlineRuns(p.title, { bold: st.titleStrong })
            const lines = wrapParts(doc, makeParts(doc, runs, titleBase), headerCol.w)
            flowLines(doc, headerCol, lines, titleBase.size * 1.3, titleBase.size, 0, headAlign)
        })
    }
    if (contacts.length && st.contacts === 'aside') {
        const side: Column = {
            x: geo.ml + geo.contentW * st.headerSplit,
            w: geo.contentW * st.headerAsideWidth,
            y: headerTop - em * 0.1,
            page: headerCol.page
        }
        drawContacts(ctx, side, contacts, true, 'right')
        if (side.page === headerCol.page) headerCol.y = Math.min(headerCol.y, side.y)
        else {
            headerCol.y = side.y
            headerCol.page = side.page
        }
    } else if (contacts.length && st.contacts === 'inline') {
        headerCol.y -= em * st.contactGap
        drawContacts(ctx, headerCol, contacts, false, headAlign)
    }
    if (withPhoto && photo) {
        const figure = openElem(doc, 'Figure', { alt: `Photograph of ${displayName}` })
        beginContent(doc, figure, 0)
        let photoX = geo.ml + geo.contentW - photoBox
        if (photoPos === 'left') photoX = geo.ml
        else if (photoPos === 'center') photoX = geo.ml + (geo.contentW - photoBox) / 2
        const top = photoPos === 'center' ? photoTop : headerTop
        drawImageCover(doc.page(0), photo, photoX, top - photoBox, photoBox, photoBox, false)
        endContent(doc)
        closeElem(doc)
        if (headerCol.page === 0 && photoPos !== 'center') {
            headerCol.y = Math.min(headerCol.y, headerTop - photoBox)
        }
    }
    closeElem(doc)
    discardIfEmpty(doc, headerElem)
    headerCol.w = geo.contentW
    headerCol.x = geo.ml
    return headerCol
}
