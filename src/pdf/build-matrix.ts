import { inlineText } from '@/shared/sanitize'
import { tableLayout } from '@/core/table'
import type { TableCell, TableLine } from '@/core/table'
import type { MatrixSection } from '@/core/types'
import { totalWidth } from './build-context'
import type { BuildContext } from './build-context'
import { ensure, fillRect } from './doc'
import type { Column } from './doc'
import { inlineRuns } from './rich'
import { drawLine, flowLines, makeParts, wrapParts } from './text'

/** Column widths for a table-mode matrix: weight shares of the space left by the gutters. */
function matrixWidths(count: number, weights: number[], total: number, gap: number): number[] {
    const sum = weights.reduce((acc, weight) => acc + weight, 0) || count
    const avail = total - gap * (count - 1)
    return Array.from({ length: count }, (_unused, i) => (avail * (weights[i] ?? 1)) / sum)
}

export function drawMatrix(ctx: BuildContext, col: Column, sec: MatrixSection): void {
    const { doc, st, em, body, hairline, tagged } = ctx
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
