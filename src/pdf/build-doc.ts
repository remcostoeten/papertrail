import { ACCENTS, SIZES, spacingScale } from '@/core/constants'
import { styleOf } from '@/core/style'
import type { PaintKey } from '@/core/style'
import { inlineText, safeHref } from '@/shared/sanitize'
import { inSidebar } from '@/shared/columns'
import { tableLayout } from '@/core/table'
import type { TableCell, TableLine } from '@/core/table'
import { hasEntries } from '@/core/types'
import type {
    DetailEntry,
    DetailSection,
    LanguageEntry,
    LanguagesSection,
    MatrixSection,
    Resume,
    Section
} from '@/core/types'
import { mixWhite, rgbOf } from './color'
import {
    beginContent,
    closeElem,
    discardIfEmpty,
    endContent,
    ensure,
    fillRect,
    keepTogether,
    newDoc,
    openElem,
    pageBreak
} from './doc'
import type { Column, PdfDoc, TextBase } from './doc'
import { PDF_FAMS } from './fonts'
import type { FontSet } from './fonts'
import { drawImageCover, roundRectPath } from './graphics'
import { geometryOf } from './page'
import type { PdfPhoto } from './photo'
import { flowRich, inlineRuns } from './rich'
import { drawLine, flowLines, flowRuns, makeParts, wrapParts } from './text'
import type { Align, Part, Run } from './text'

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

type SectionOptions = {
    first?: boolean
    plainHeading?: boolean
    headingLevel?: string
}

/** Which of a section's entries to draw: the first one alone, or everything after it. */
type EntryRange = 'first' | 'rest'

type Cell = {
    parts: Part[]
    width: number
}

function splitList(raw: string): string[] {
    return raw
        .split(',')
        .map(x => x.trim())
        .filter(Boolean)
}

function totalWidth(parts: Part[]): number {
    return parts.reduce((sum, part) => sum + part.width, 0)
}

export function buildPdfDoc(state: Resume, photo: PdfPhoto | null, fonts: FontSet): PdfDoc {
    const s = state.settings
    const st = styleOf(s.template)
    const fams = PDF_FAMS[s.font] || PDF_FAMS.serif
    const em = 11 * (SIZES[s.size] || 1)
    const sp = spacingScale(s.spacing)
    const accentHex = s.accent || ACCENTS[0]
    const accent = rgbOf(accentHex)
    const ink = rgbOf('#1A1A1A')
    const muted = rgbOf('#555555')
    const faint = rgbOf('#666666')
    const hairline = rgbOf('#C4CBD3')
    const paints: Record<PaintKey, string> = { accent, ink, hairline }
    const headingColor = st.headingAccent ? accent : ink
    const nameColor = st.nameAccent ? accent : ink
    const linkColor = st.linkAccent ? accent : ink
    const photoPos = state.settings.photoPos ?? 'right'
    const withPhoto = photo && st.photo && st.layout !== 'sidebar'
    const headAlign: Align = withPhoto && photoPos === 'center' ? 'center' : st.headAlign

    const geo = geometryOf(s)
    const doc = newDoc(fonts, geo)
    const p = state.personal

    function body(size: number, color?: string): TextBase {
        return { fam: fams.body, size, color: color ?? ink, tc: 0 }
    }

    function head(size: number, color?: string): TextBase {
        return { fam: fams.head, size, color: color ?? ink, tc: 0 }
    }

    function styledRich(col: Column, html: string, size: number): void {
        const base = body(size)
        base.linkColor = linkColor
        flowRich(doc, col, html, base, size * 0.35)
    }

    /** Draws one tagged block: opens the element, marks the content, restores the stack. */
    function tagged(col: Column, type: string, attrs: object, draw: () => void): void {
        const elem = openElem(doc, type, attrs)
        beginContent(doc, elem, col.page)
        draw()
        endContent(doc)
        closeElem(doc)
        discardIfEmpty(doc, elem)
    }

    const contacts = p.contacts
        .filter(c => c.value)
        .map(c => {
            const key = c.label.trim().toLowerCase()
            return STANDARD_LABELS.has(key) ? c.value : `${c.label.trim()}: ${c.value}`
        })

    function drawContacts(col: Column, stacked: boolean, align: Align = 'left'): void {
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
    const displayName = p.name || 'Your Name'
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
        drawContacts(side, true, 'right')
        if (side.page === headerCol.page) headerCol.y = Math.min(headerCol.y, side.y)
        else {
            headerCol.y = side.y
            headerCol.page = side.page
        }
    } else if (contacts.length && st.contacts === 'inline') {
        headerCol.y -= em * st.contactGap
        drawContacts(headerCol, false, headAlign)
    }
    if (withPhoto && photo) {
        const figure = openElem(doc, 'Figure', { alt: `Photograph of ${displayName}` })
        beginContent(doc, figure, 0)
        const photoX =
            photoPos === 'left'
                ? geo.ml
                : photoPos === 'center'
                  ? geo.ml + (geo.contentW - photoBox) / 2
                  : geo.ml + geo.contentW - photoBox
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

    function drawHeading(col: Column, title: string, ruled: boolean, level: string): void {
        const size = em * st.headingScale
        const base = head(size, headingColor)
        base.tc = size * st.headingTracking
        const runs = inlineRuns(title || ' ', { bold: st.headingBold }).map(run => ({
            ...run,
            text: run.text.toUpperCase()
        }))
        const parts = makeParts(doc, runs, base)
        const lines = wrapParts(doc, parts, col.w)
        const lineHeight = size * 1.35
        const ruleGap = size * st.ruleGap
        const ruleWeight = st.ruleWeight
        const after = em * st.headingAfter
        ensure(doc, col, lineHeight * lines.length + (ruled ? ruleGap + ruleWeight : 0) + after)

        tagged(col, level, { actual: inlineText(title || '') }, () => {
            flowLines(doc, col, lines, lineHeight, size, 0)
        })

        if (ruled) {
            col.y -= ruleGap
            fillRect(doc.page(col.page).ops, col.x, col.y, col.w, ruleWeight, paints[st.ruleColor])
        }
        col.y -= after
    }

    function drawChips(col: Column, items: string[]): void {
        const size = em * 0.82
        const base = head(size, ink)
        const padX = size * 0.7
        const gap = size * 0.55
        const chipH = size * 1.85
        const border = mixWhite(accentHex, 0.45)
        const fill = st.chipFill === 'white' ? '1 1 1' : mixWhite(accentHex, 0.07)
        let row: Cell[] = []
        let rowWidth = 0

        function flushRow(): void {
            if (!row.length) return
            ensure(doc, col, chipH + gap * 0.6)
            const page = doc.page(col.page)
            let x = col.x
            row.forEach(chip => {
                page.bg.push(
                    `/Artifact BMC ${fill} rg ${border} RG 0.7 w ${roundRectPath(x, col.y - chipH, chip.width + padX * 2, chipH, chipH / 2)} B EMC`
                )
                drawLine(
                    page,
                    x + padX,
                    col.y,
                    chipH,
                    size,
                    chip.parts,
                    'left',
                    chip.width,
                    chip.width
                )
                x += chip.width + padX * 2 + gap
            })
            col.y -= chipH + gap * 0.6
            row = []
            rowWidth = 0
        }

        items.forEach(text => {
            const parts = makeParts(doc, inlineRuns(text), base)
            const width = totalWidth(parts)
            if (row.length && rowWidth + width + padX * 2 + gap > col.w) flushRow()
            row.push({ parts, width })
            rowWidth += width + padX * 2 + gap
        })
        flushRow()
        col.y += gap * 0.6
    }

    function drawSplitRow(
        col: Column,
        leftRuns: Run[],
        rightRuns: Run[],
        leftBase: TextBase,
        rightBase: TextBase
    ): void {
        const rightParts = rightRuns.length ? makeParts(doc, rightRuns, rightBase) : []
        const rightWidth = totalWidth(rightParts)
        const leftWidth = col.w - (rightWidth ? rightWidth + em * 0.8 : 0)
        const lines = wrapParts(doc, makeParts(doc, leftRuns, leftBase), leftWidth)
        if (!lines.length && rightWidth) lines.push({ parts: [], width: 0 })
        const lineHeight = leftBase.size * 1.35

        lines.forEach((line, i) => {
            ensure(doc, col, lineHeight)
            const page = doc.page(col.page)
            drawLine(
                page,
                col.x,
                col.y,
                lineHeight,
                leftBase.size,
                line.parts,
                'left',
                leftWidth,
                line.width
            )
            if (i === 0 && rightWidth) {
                drawLine(
                    page,
                    col.x,
                    col.y,
                    lineHeight,
                    rightBase.size,
                    rightParts,
                    'right',
                    col.w,
                    rightWidth
                )
            }
            col.y -= lineHeight
        })
    }

    /** The link line and rich description shared by every entry layout. */
    function drawEntryTail(col: Column, entry: DetailEntry): void {
        const href = safeHref(entry.link ?? '')
        if (href) {
            const label = entry.link ?? ''
            tagged(col, 'P', { actual: label }, () => {
                const linkBase = body(em * 0.88, linkColor)
                linkBase.linkColor = linkColor
                flowLines(
                    doc,
                    col,
                    wrapParts(
                        doc,
                        makeParts(
                            doc,
                            [{ text: label.replace(/^https?:\/\//, ''), href }],
                            linkBase
                        ),
                        col.w
                    ),
                    linkBase.size * 1.35,
                    linkBase.size,
                    0
                )
            })
        }
        if (entry.desc) {
            col.y -= em * st.descGap
            styledRich(col, entry.desc, em * st.descScale)
        }
    }

    /** Column widths for a table-mode matrix: weight shares of the space left by the gutters. */
    function matrixWidths(count: number, weights: number[], total: number, gap: number): number[] {
        const sum = weights.reduce((acc, weight) => acc + weight, 0) || count
        const avail = total - gap * (count - 1)
        return Array.from({ length: count }, (_unused, i) => (avail * (weights[i] ?? 1)) / sum)
    }

    function drawMatrix(col: Column, sec: MatrixSection): void {
        const layout = tableLayout(sec, { flatten: st.flattenTables })
        if (!layout.lines.length) return
        const base = body(em * 0.92)
        const lineHeight = base.size * 1.4
        const gap = em * st.matrixGap
        const rowGap = em * st.matrixRowGap

        function drawSubhead(line: TableLine): void {
            const text = line.cells[0]?.text ?? ''
            tagged(col, 'P', { actual: inlineText(text) }, () => {
                const lines = wrapParts(
                    doc,
                    makeParts(doc, inlineRuns(text, { bold: true }), base),
                    col.w
                )
                flowLines(doc, col, lines, lineHeight, base.size, 0)
            })
        }

        if (layout.mode === 'list') {
            const labels = layout.lines.map(line => {
                const text = line.subhead ? '' : (line.cells[0]?.text ?? '')
                return text ? makeParts(doc, inlineRuns(text, { bold: true }), base) : []
            })
            const widest = labels.reduce((max, parts) => Math.max(max, totalWidth(parts)), 0)
            const labelW = widest ? Math.min(widest + gap, col.w * st.matrixLabelMax) : 0
            const valueW = col.w - labelW

            layout.lines.forEach((line, i) => {
                if (i) col.y -= rowGap * (line.subhead ? 2 : 1)
                if (line.subhead) {
                    drawSubhead(line)
                    return
                }
                const label = labels[i] ?? []
                const labelText = line.cells[0]?.text ?? ''
                const values = line.cells[1]?.text ?? ''
                const spokenRow = [labelText, values].filter(Boolean).map(inlineText).join(': ')
                tagged(col, 'P', { actual: spokenRow }, () => {
                    const lines = wrapParts(doc, makeParts(doc, inlineRuns(values), base), valueW)
                    if (!lines.length) lines.push({ parts: [], width: 0 })
                    lines.forEach((line2, li) => {
                        ensure(doc, col, lineHeight)
                        const page = doc.page(col.page)
                        if (li === 0 && label.length) {
                            const width = totalWidth(label)
                            drawLine(
                                page,
                                col.x,
                                col.y,
                                lineHeight,
                                base.size,
                                label,
                                'left',
                                width,
                                width
                            )
                        }
                        drawLine(
                            page,
                            col.x + labelW,
                            col.y,
                            lineHeight,
                            base.size,
                            line2.parts,
                            'left',
                            valueW,
                            line2.width
                        )
                        col.y -= lineHeight
                    })
                })
            })
            return
        }

        const widths = matrixWidths(layout.count, layout.weights, col.w, gap)
        const xs: number[] = []
        let cursor = col.x
        widths.forEach(width => {
            xs.push(cursor)
            cursor += width + gap
        })

        function spoken(cells: TableCell[]): string {
            return cells
                .map(cell => inlineText(cell.text))
                .filter(Boolean)
                .join(layout.count === 2 ? ': ' : ', ')
        }

        function drawCells(cells: TableCell[], bold: boolean): void {
            const wrapped = cells.map((cell, i) =>
                wrapParts(
                    doc,
                    makeParts(doc, inlineRuns(cell.text, { bold: bold || cell.bold }), base),
                    widths[i] ?? col.w
                )
            )
            const height = wrapped.reduce((max, lines) => Math.max(max, lines.length), 1)
            Array.from({ length: height }).forEach((_unused, li) => {
                ensure(doc, col, lineHeight)
                const page = doc.page(col.page)
                wrapped.forEach((lines, ci) => {
                    const line = lines[li]
                    if (!line) return
                    drawLine(
                        page,
                        xs[ci] ?? col.x,
                        col.y,
                        lineHeight,
                        base.size,
                        line.parts,
                        cells[ci]?.align ?? 'left',
                        widths[ci] ?? col.w,
                        line.width
                    )
                })
                col.y -= lineHeight
            })
        }

        if (layout.header) {
            const cells: TableCell[] = layout.header.map((text, i) => ({
                text,
                align: layout.aligns[i] ?? 'left',
                bold: true
            }))
            tagged(col, 'P', { actual: spoken(cells) }, () => {
                drawCells(cells, true)
            })
            col.y -= rowGap * 0.5
            ensure(doc, col, st.ruleWeight)
            fillRect(doc.page(col.page).ops, col.x, col.y, col.w, st.ruleWeight, hairline)
            col.y -= rowGap
        }

        layout.lines.forEach((line, i) => {
            if (i) col.y -= rowGap * (line.subhead ? 2 : 1)
            if (line.subhead) {
                drawSubhead(line)
                return
            }
            tagged(col, 'P', { actual: spoken(line.cells) }, () => {
                drawCells(line.cells, false)
            })
        })
    }

    function drawSectionBody(col: Column, sec: Section, range?: EntryRange): void {
        if (sec.type === 'summary') {
            styledRich(col, sec.text, em * 0.95)
            return
        }
        if (sec.type === 'skills') {
            const skills = splitList(sec.skills)
            if (!skills.length) return
            if (st.typesetTags) {
                tagged(col, 'P', { actual: inlineText(skills.join(', ')) }, () => {
                    flowRuns(doc, col, inlineRuns(skills.join(', ')), body(em * 0.92))
                })
                return
            }
            const list = openElem(doc, 'L', { listNumbering: 'None' })
            openElem(doc, 'LI')
            const inner = openElem(doc, 'LBody', { actual: inlineText(skills.join(', ')) })
            beginContent(doc, inner, col.page)
            drawChips(col, skills)
            endContent(doc)
            closeElem(doc)
            closeElem(doc)
            closeElem(doc)
            discardIfEmpty(doc, list)
            return
        }
        if (sec.type === 'interests') {
            const bits = splitList(sec.skills)
            if (!bits.length) return
            tagged(col, 'P', { actual: inlineText(bits.join(', ')) }, () => {
                flowRuns(doc, col, inlineRuns(bits.join(' · ')), body(em * 0.92))
            })
            return
        }
        if (sec.type === 'matrix') {
            drawMatrix(col, sec)
            return
        }
        if (sec.type === 'languages') {
            drawLanguages(col, sec, range)
            return
        }

        drawEntries(col, sec, range)
    }

    /** Draws the block as a unit when the section asks for it, else straight into the flow. */
    function block(col: Column, sec: Section, draw: () => void): void {
        if (sec.keepTogether) keepTogether(doc, col, draw)
        else draw()
    }

    /** The index span `range` selects from a list whose first drawable item is at `first`. */
    function span(range: EntryRange | undefined, first: number, length: number): [number, number] {
        if (range === 'first') return [0, Math.min(first + 1, length)]
        if (range === 'rest') return [first + 1, length]
        return [0, length]
    }

    function drawLanguages(col: Column, sec: LanguagesSection, range?: EntryRange): void {
        const entries = sec.entries.filter(x => x.lang)
        const [from, to] = span(range, 0, entries.length)
        for (let i = from; i < to; i++) {
            const entry = entries[i]
            if (!entry) continue
            if (i) col.y -= em * 0.3
            block(col, sec, () => drawLanguage(col, entry))
        }
    }

    function drawLanguage(col: Column, entry: LanguageEntry): void {
        const label = entry.lang + (entry.level ? ` — ${entry.level}` : '')
        tagged(col, 'P', { actual: inlineText(label) }, () => {
            if (st.typesetTags) {
                flowRuns(doc, col, inlineRuns(label), body(em * 0.92))
                return
            }
            drawSplitRow(
                col,
                inlineRuns(entry.lang, { bold: true }),
                entry.level ? inlineRuns(entry.level) : [],
                body(em * 0.92),
                body(em * 0.83, faint)
            )
        })
    }

    function drawEntries(col: Column, sec: DetailSection, range?: EntryRange): void {
        const first = sec.entries.findIndex(entry => !entry.hidden)
        const [from, to] = span(
            range,
            first === -1 ? sec.entries.length : first,
            sec.entries.length
        )
        for (let i = from; i < to; i++) {
            const entry = sec.entries[i]
            if (!entry || entry.hidden) continue
            if (i) col.y -= em * st.entryGap * sp
            block(col, sec, () => drawEntry(col, entry))
        }
    }

    function drawEntry(col: Column, entry: DetailEntry): void {
        const dates = [entry.start, entry.end].filter(Boolean).join(' — ')
        const sub = [entry.org, entry.loc].filter(Boolean).join(' · ')
        ensure(doc, col, em * 2.6)

        const item = openElem(doc, 'Sect')
        const role = entry.role || 'Untitled'

        if (st.entryLayout !== 'role-first') {
            const primary = entry.org || role
            const secondary = entry.org ? role : ''
            const spoken = [primary, entry.loc, secondary, dates]
                .filter(Boolean)
                .map(inlineText)
                .join(', ')

            tagged(col, 'H3', { actual: spoken }, () => {
                if (st.entryLayout === 'compact') {
                    const left: Run[] = inlineRuns(primary, { bold: true })
                    if (entry.loc) left.push(...inlineRuns(` | ${entry.loc}`, { color: muted }))
                    drawSplitRow(
                        col,
                        left,
                        dates ? inlineRuns(dates, { italic: true }) : [],
                        body(em),
                        body(em * 0.95)
                    )
                    if (secondary) {
                        const roleBase = body(em * 0.95)
                        flowLines(
                            doc,
                            col,
                            wrapParts(
                                doc,
                                makeParts(doc, inlineRuns(secondary, { bold: true }), roleBase),
                                col.w
                            ),
                            roleBase.size * 1.35,
                            roleBase.size,
                            0
                        )
                    }
                    return
                }
                drawSplitRow(
                    col,
                    inlineRuns(primary, { bold: true }),
                    entry.loc ? inlineRuns(entry.loc) : [],
                    body(em),
                    body(em)
                )
                if (secondary || dates) {
                    drawSplitRow(
                        col,
                        secondary ? inlineRuns(secondary, { italic: true }) : [],
                        dates ? inlineRuns(dates, { italic: true }) : [],
                        body(em * 0.9),
                        body(em * 0.9)
                    )
                }
            })
            drawEntryTail(col, entry)
            closeElem(doc)
            discardIfEmpty(doc, item)
            return
        }

        tagged(
            col,
            'H3',
            { actual: [role, dates].filter(Boolean).map(inlineText).join(', ') },
            () => {
                drawSplitRow(
                    col,
                    inlineRuns(role, { bold: true }),
                    dates ? inlineRuns(dates) : [],
                    body(em),
                    body(em * 0.8, faint)
                )
            }
        )
        if (sub) {
            tagged(col, 'P', { actual: inlineText(sub) }, () => {
                const subBase = body(em * 0.92, muted)
                flowLines(
                    doc,
                    col,
                    wrapParts(
                        doc,
                        makeParts(doc, inlineRuns(sub, { italic: true }), subBase),
                        col.w
                    ),
                    subBase.size * 1.35,
                    subBase.size,
                    0
                )
            })
        }
        drawEntryTail(col, entry)
        closeElem(doc)
        discardIfEmpty(doc, item)
    }

    /**
     * The heading plus the body, kept together as one block when asked. An entry section
     * keeps only its first entry with the heading; the remaining entries are each kept
     * whole on their own, so a long section can still flow across pages.
     */
    function drawHeadingAndBody(col: Column, sec: Section, ruled: boolean, level: string): void {
        if (!sec.keepTogether) {
            drawHeading(col, sec.title, ruled, level)
            drawSectionBody(col, sec)
            return
        }
        if (!hasEntries(sec)) {
            keepTogether(doc, col, () => {
                drawHeading(col, sec.title, ruled, level)
                drawSectionBody(col, sec)
            })
            return
        }
        keepTogether(doc, col, () => {
            drawHeading(col, sec.title, ruled, level)
            drawSectionBody(col, sec, 'first')
        })
        drawSectionBody(col, sec, 'rest')
    }

    function drawSection(col: Column, sec: Section, opts: SectionOptions = {}): void {
        if (sec.pageBreak) pageBreak(doc, col)
        else if (!opts.first) col.y -= em * st.sectionGap * sp
        const level = opts.headingLevel ?? 'H2'
        const section = openElem(doc, 'Sect', { title: sec.title })

        if (st.layout === 'ledger') {
            const labelW = col.w * 0.26
            ensure(doc, col, em * 3)
            const labelCol: Column = { x: col.x, w: labelW, y: col.y, page: col.page }
            drawHeading(labelCol, sec.title, false, level)
            const bodyCol: Column = {
                x: col.x + labelW + em * 1.4,
                w: col.w - labelW - em * 1.4,
                y: col.y,
                page: col.page
            }
            if (sec.keepTogether && !hasEntries(sec)) {
                keepTogether(doc, bodyCol, () => drawSectionBody(bodyCol, sec))
            } else {
                drawSectionBody(bodyCol, sec)
            }
            col.y = Math.min(bodyCol.y, labelCol.page === bodyCol.page ? labelCol.y : bodyCol.y)
            col.page = bodyCol.page
            closeElem(doc)
            discardIfEmpty(doc, section)
            return
        }

        drawHeadingAndBody(col, sec, !opts.plainHeading, level)
        closeElem(doc)
        discardIfEmpty(doc, section)
    }

    const visible = state.sections.filter(sec => sec.visible)

    if (st.headerRule !== 'none') {
        headerCol.y -= em * st.headerRuleGap * (st.headerRuleSpaced ? sp : 1)
        fillRect(
            doc.page(headerCol.page).ops,
            headerCol.x,
            headerCol.y,
            geo.contentW,
            st.headerRuleWeight,
            paints[st.headerRule]
        )
    }

    if (st.layout === 'sidebar') {
        const top = headerCol.y - em * st.sectionGap * sp
        const sideW = geo.contentW * 0.31
        const padX = em
        const padY = em * 1.1
        const side: Column = {
            x: geo.ml + padX,
            w: sideW - padX * 2,
            y: top - padY,
            page: headerCol.page
        }
        const sideStartPage = side.page
        const sideStartY = top
        let first = true

        const aside = openElem(doc, 'Sect', { title: 'Sidebar' })
        if (photo) {
            const size = em * 6
            ensure(doc, side, size + em * 1.2)
            const figure = openElem(doc, 'Figure', { alt: `Photograph of ${displayName}` })
            beginContent(doc, figure, side.page)
            drawImageCover(
                doc.page(side.page),
                photo,
                side.x + (side.w - size) / 2,
                side.y - size,
                size,
                size,
                true
            )
            endContent(doc)
            closeElem(doc)
            side.y -= size + em * 1.2
        }
        if (contacts.length) {
            drawHeading(side, 'Contact', false, 'H2')
            drawContacts(side, true)
            first = false
        }
        visible.filter(inSidebar).forEach(sec => {
            drawSection(side, sec, { first, plainHeading: true })
            first = false
        })
        closeElem(doc)
        discardIfEmpty(doc, aside)

        for (let pi = sideStartPage; pi <= side.page; pi++) {
            const boxTop = pi === sideStartPage ? sideStartY : geo.topY + padY
            const boxBottom = pi === side.page ? side.y - padY : geo.mb - padY
            fillRect(
                doc.page(pi).bg,
                geo.ml,
                boxBottom,
                sideW,
                boxTop - boxBottom,
                mixWhite(accentHex, 0.06)
            )
        }

        const main: Column = {
            x: geo.ml + sideW + em * 2.2,
            w: geo.contentW - sideW - em * 2.2,
            y: top,
            page: headerCol.page
        }
        let firstMain = true
        visible
            .filter(sec => !inSidebar(sec))
            .forEach(sec => {
                drawSection(main, sec, { first: firstMain })
                firstMain = false
            })
    } else {
        visible.forEach(sec => drawSection(headerCol, sec, {}))
    }

    endContent(doc)
    return doc
}
