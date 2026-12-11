import { inlineText, safeHref } from '@/shared/sanitize'
import type {
    DetailEntry,
    DetailSection,
    LanguageEntry,
    LanguagesSection,
    Section
} from '@/core/types'
import { drawSplitRow } from './build-blocks'
import type { BuildContext } from './build-context'
import { closeElem, discardIfEmpty, ensure, keepTogether, openElem } from './doc'
import type { Column } from './doc'
import { inlineRuns } from './rich'
import { flowLines, flowRuns, makeParts, wrapParts } from './text'
import type { Run } from './text'

/** Which of a section's entries to draw: the first one alone, or everything after it. */
export type EntryRange = 'first' | 'rest'

/** The link line and rich description shared by every entry layout. */
function drawEntryTail(ctx: BuildContext, col: Column, entry: DetailEntry): void {
    const { doc, st, em, body, linkColor, styledRich, tagged } = ctx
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
                    makeParts(doc, [{ text: label.replace(/^https?:\/\//, ''), href }], linkBase),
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

/** Draws the block as a unit when the section asks for it, else straight into the flow. */
function block(ctx: BuildContext, col: Column, sec: Section, draw: () => void): void {
    if (sec.keepTogether) keepTogether(ctx.doc, col, draw)
    else draw()
}

/** The index span `range` selects from a list whose first drawable item is at `first`. */
function span(range: EntryRange | undefined, first: number, length: number): [number, number] {
    if (range === 'first') return [0, Math.min(first + 1, length)]
    if (range === 'rest') return [first + 1, length]
    return [0, length]
}

export function drawLanguages(
    ctx: BuildContext,
    col: Column,
    sec: LanguagesSection,
    range?: EntryRange
): void {
    const { em } = ctx
    const entries = sec.entries.filter(x => x.lang)
    const [from, to] = span(range, 0, entries.length)
    for (let i = from; i < to; i++) {
        const entry = entries[i]
        if (!entry) continue
        if (i) col.y -= em * 0.3
        block(ctx, col, sec, () => drawLanguage(ctx, col, entry))
    }
}

function drawLanguage(ctx: BuildContext, col: Column, entry: LanguageEntry): void {
    const { doc, st, em, body, faint, tagged } = ctx
    const label = entry.lang + (entry.level ? ` — ${entry.level}` : '')
    tagged(col, 'P', { actual: inlineText(label) }, () => {
        if (st.typesetTags) {
            flowRuns(doc, col, inlineRuns(label), body(em * 0.92))
            return
        }
        drawSplitRow(
            ctx,
            col,
            inlineRuns(entry.lang, { bold: true }),
            entry.level ? inlineRuns(entry.level) : [],
            body(em * 0.92),
            body(em * 0.83, faint)
        )
    })
}

export function drawEntries(
    ctx: BuildContext,
    col: Column,
    sec: DetailSection,
    range?: EntryRange
): void {
    const { st, em, sp } = ctx
    const first = sec.entries.findIndex(entry => !entry.hidden)
    const [from, to] = span(range, first === -1 ? sec.entries.length : first, sec.entries.length)
    for (let i = from; i < to; i++) {
        const entry = sec.entries[i]
        if (!entry || entry.hidden) continue
        if (i) col.y -= em * st.entryGap * sp
        block(ctx, col, sec, () => drawEntry(ctx, col, entry))
    }
}

function drawEntry(ctx: BuildContext, col: Column, entry: DetailEntry): void {
    const { doc, st, em, body, muted, faint, tagged } = ctx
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
                    ctx,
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
                ctx,
                col,
                inlineRuns(primary, { bold: true }),
                entry.loc ? inlineRuns(entry.loc) : [],
                body(em),
                body(em)
            )
            if (secondary || dates) {
                drawSplitRow(
                    ctx,
                    col,
                    secondary ? inlineRuns(secondary, { italic: true }) : [],
                    dates ? inlineRuns(dates, { italic: true }) : [],
                    body(em * 0.9),
                    body(em * 0.9)
                )
            }
        })
        drawEntryTail(ctx, col, entry)
        closeElem(doc)
        discardIfEmpty(doc, item)
        return
    }

    tagged(col, 'H3', { actual: [role, dates].filter(Boolean).map(inlineText).join(', ') }, () => {
        drawSplitRow(
            ctx,
            col,
            inlineRuns(role, { bold: true }),
            dates ? inlineRuns(dates) : [],
            body(em),
            body(em * 0.8, faint)
        )
    })
    if (sub) {
        tagged(col, 'P', { actual: inlineText(sub) }, () => {
            const subBase = body(em * 0.92, muted)
            flowLines(
                doc,
                col,
                wrapParts(doc, makeParts(doc, inlineRuns(sub, { italic: true }), subBase), col.w),
                subBase.size * 1.35,
                subBase.size,
                0
            )
        })
    }
    drawEntryTail(ctx, col, entry)
    closeElem(doc)
    discardIfEmpty(doc, item)
}
