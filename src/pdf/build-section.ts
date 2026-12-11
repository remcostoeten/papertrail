import { inlineText } from '@/shared/sanitize'
import { hasEntries } from '@/core/types'
import type { Section } from '@/core/types'
import { drawChips, drawHeading } from './build-blocks'
import { splitList } from './build-context'
import type { BuildContext } from './build-context'
import { drawEntries, drawLanguages } from './build-entries'
import type { EntryRange } from './build-entries'
import { drawMatrix } from './build-matrix'
import {
    beginContent,
    closeElem,
    discardIfEmpty,
    endContent,
    ensure,
    keepTogether,
    openElem,
    pageBreak
} from './doc'
import type { Column } from './doc'
import { inlineRuns } from './rich'
import { flowRuns } from './text'

export type SectionOptions = {
    first?: boolean
    plainHeading?: boolean
    headingLevel?: string
}

function drawSectionBody(ctx: BuildContext, col: Column, sec: Section, range?: EntryRange): void {
    const { doc, st, em, body, styledRich, tagged } = ctx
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
        drawChips(ctx, col, skills)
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
        drawMatrix(ctx, col, sec)
        return
    }
    if (sec.type === 'languages') {
        drawLanguages(ctx, col, sec, range)
        return
    }

    drawEntries(ctx, col, sec, range)
}

/**
 * The heading plus the body, kept together as one block when asked. An entry section
 * keeps only its first entry with the heading; the remaining entries are each kept
 * whole on their own, so a long section can still flow across pages.
 */
function drawHeadingAndBody(
    ctx: BuildContext,
    col: Column,
    sec: Section,
    ruled: boolean,
    level: string
): void {
    const { doc } = ctx
    if (!sec.keepTogether) {
        drawHeading(ctx, col, sec.title, ruled, level)
        drawSectionBody(ctx, col, sec)
        return
    }
    if (!hasEntries(sec)) {
        keepTogether(doc, col, () => {
            drawHeading(ctx, col, sec.title, ruled, level)
            drawSectionBody(ctx, col, sec)
        })
        return
    }
    keepTogether(doc, col, () => {
        drawHeading(ctx, col, sec.title, ruled, level)
        drawSectionBody(ctx, col, sec, 'first')
    })
    drawSectionBody(ctx, col, sec, 'rest')
}

export function drawSection(
    ctx: BuildContext,
    col: Column,
    sec: Section,
    opts: SectionOptions = {}
): void {
    const { doc, st, em, sp } = ctx
    if (sec.pageBreak) pageBreak(doc, col)
    else if (!opts.first) col.y -= em * st.sectionGap * sp
    const level = opts.headingLevel ?? 'H2'
    const section = openElem(doc, 'Sect', { title: sec.title })

    if (st.layout === 'ledger') {
        const labelW = col.w * 0.26
        ensure(doc, col, em * 3)
        const labelCol: Column = { x: col.x, w: labelW, y: col.y, page: col.page }
        drawHeading(ctx, labelCol, sec.title, false, level)
        const bodyCol: Column = {
            x: col.x + labelW + em * 1.4,
            w: col.w - labelW - em * 1.4,
            y: col.y,
            page: col.page
        }
        if (sec.keepTogether && !hasEntries(sec)) {
            keepTogether(doc, bodyCol, () => drawSectionBody(ctx, bodyCol, sec))
        } else {
            drawSectionBody(ctx, bodyCol, sec)
        }
        col.y = Math.min(bodyCol.y, labelCol.page === bodyCol.page ? labelCol.y : bodyCol.y)
        col.page = bodyCol.page
        closeElem(doc)
        discardIfEmpty(doc, section)
        return
    }

    drawHeadingAndBody(ctx, col, sec, !opts.plainHeading, level)
    closeElem(doc)
    discardIfEmpty(doc, section)
}
