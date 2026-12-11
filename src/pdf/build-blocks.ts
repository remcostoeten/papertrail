import { inlineText } from '@/shared/sanitize'
import { totalWidth } from './build-context'
import type { BuildContext, Cell } from './build-context'
import { mixWhite } from './color'
import { ensure, fillRect } from './doc'
import type { Column, TextBase } from './doc'
import { roundRectPath } from './graphics'
import { inlineRuns } from './rich'
import { drawLine, flowLines, makeParts, wrapParts } from './text'
import type { Run } from './text'

export function drawHeading(
    ctx: BuildContext,
    col: Column,
    title: string,
    ruled: boolean,
    level: string
): void {
    const { doc, st, em, head, headingColor, paints, tagged } = ctx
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

export function drawChips(ctx: BuildContext, col: Column, items: string[]): void {
    const { doc, st, em, head, ink, accentHex } = ctx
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
            drawLine(page, x + padX, col.y, chipH, size, chip.parts, 'left', chip.width, chip.width)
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

export function drawSplitRow(
    ctx: BuildContext,
    col: Column,
    leftRuns: Run[],
    rightRuns: Run[],
    leftBase: TextBase,
    rightBase: TextBase
): void {
    const { doc, em } = ctx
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
