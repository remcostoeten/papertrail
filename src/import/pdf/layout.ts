import type { DocParagraph, DocRun } from '../types'
import type { TextItem } from './content'

export type PlacedItem = TextItem & { href?: string }

type Line = {
    items: PlacedItem[]
    y: number
    size: number
    left: number
    right: number
}

// `+` and a bare `-` are left out on purpose: they lead phone numbers and date ranges far
// more often than they lead a list item.
const BULLET = /^[•‣▪◦●○·∙⁃▶►]\s*|^[-–—*]\s+/u

function median(values: number[]): number {
    if (!values.length) return 0
    const sorted = values.slice().sort((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * The widest empty vertical band in the middle of the page, if there is one. A resume with
 * a sidebar has to be read one column at a time; reading it by baseline alone interleaves
 * the two and produces nonsense.
 */
function findGutter(items: PlacedItem[], left: number, right: number): [number, number] | null {
    const width = right - left
    if (width <= 0 || items.length < 12) return null

    const bins = 120
    const filled = new Array<boolean>(bins).fill(false)
    items.forEach(item => {
        const from = Math.max(0, Math.floor(((item.x - left) / width) * bins))
        const to = Math.min(bins - 1, Math.ceil(((item.xEnd - left) / width) * bins))
        for (let i = from; i <= to; i += 1) filled[i] = true
    })

    let best: [number, number] | null = null
    let run = -1
    for (let i = Math.floor(bins * 0.2); i <= Math.ceil(bins * 0.8); i += 1) {
        if (!filled[i]) {
            if (run < 0) run = i
            continue
        }
        if (run >= 0 && (!best || i - run > best[1] - best[0])) best = [run, i]
        run = -1
    }
    if (run >= 0 && (!best || Math.ceil(bins * 0.8) - run > best[1] - best[0])) {
        best = [run, Math.ceil(bins * 0.8)]
    }
    if (!best || best[1] - best[0] < bins * 0.035) return null
    return [left + (best[0] / bins) * width, left + (best[1] / bins) * width]
}

/**
 * Splits a page into reading order: a full-width header, then the left column, then the
 * right. The header is everything above the last run that crosses the gutter, so a banner
 * over a two-column body stays where it belongs.
 */
function columns(items: PlacedItem[]): PlacedItem[][] {
    if (!items.length) return []
    const left = Math.min(...items.map(item => item.x))
    const right = Math.max(...items.map(item => item.xEnd))
    const gutter = findGutter(items, left, right)
    if (!gutter) return [items]

    const [start, end] = gutter
    const crossing = items.filter(item => item.x < start && item.xEnd > end)
    const boundary = crossing.length
        ? Math.max(...crossing.map(item => item.y + item.size))
        : -Infinity

    const head = items.filter(item => item.y <= boundary)
    const rest = items.filter(item => item.y > boundary)
    const first = rest.filter(item => (item.x + item.xEnd) / 2 < (start + end) / 2)
    const second = rest.filter(item => (item.x + item.xEnd) / 2 >= (start + end) / 2)

    const enough = Math.max(3, rest.length * 0.1)
    if (first.length < enough || second.length < enough) return [items]
    return [head, first, second].filter(group => group.length)
}

function toLines(items: PlacedItem[]): Line[] {
    const sorted = items.slice().sort((a, b) => a.y - b.y || a.x - b.x)
    const lines: Line[] = []

    sorted.forEach(item => {
        const last = lines[lines.length - 1]
        const tolerance = Math.max(1.2, item.size * 0.5)
        if (last && Math.abs(item.y - last.y) <= tolerance) {
            last.items.push(item)
            last.size = Math.max(last.size, item.size)
            last.left = Math.min(last.left, item.x)
            last.right = Math.max(last.right, item.xEnd)
            return
        }
        lines.push({ items: [item], y: item.y, size: item.size, left: item.x, right: item.xEnd })
    })

    lines.forEach(line => line.items.sort((a, b) => a.x - b.x))
    return lines
}

/** Merges a line's runs, inserting the spaces the writer expressed as horizontal gaps. */
function lineRuns(line: Line): DocRun[] {
    const runs: DocRun[] = []
    let previous: PlacedItem | null = null

    line.items.forEach(item => {
        let text = item.text
        if (previous) {
            const gap = item.x - previous.xEnd
            const needsSpace = gap > Math.max(0.18 * item.size, 0.8)
            if (needsSpace && !/\s$/.test(runs[runs.length - 1]?.text ?? '') && !/^\s/.test(text)) {
                text = ` ${text}`
            }
        }
        const last = runs[runs.length - 1]
        if (
            last &&
            last.bold === item.bold &&
            last.italic === item.italic &&
            last.href === item.href
        ) {
            last.text += text
        } else {
            runs.push({
                text,
                bold: item.bold,
                italic: item.italic,
                ...(item.href ? { href: item.href } : {})
            })
        }
        previous = item
    })

    return runs
}

const PAGE_FURNITURE = /^(page\s*)?\d+(\s*(\/|of|van)\s*\d+)?$/i

function paragraphOf(runs: DocRun[], heading: boolean, bullet: boolean): DocParagraph {
    return {
        kind: 'p',
        style: heading ? 'heading1' : '',
        runs,
        text: runs
            .map(run => run.text)
            .join('')
            .trim(),
        bullet
    }
}

function stripBullet(runs: DocRun[]): DocRun[] {
    const out = runs.map(run => ({ ...run }))
    const first = out[0]
    if (first) first.text = first.text.replace(BULLET, '')
    return out.filter(run => run.text)
}

function allBold(line: Line): boolean {
    return line.items.every(item => item.bold || !item.text.trim())
}

type Draft = {
    runs: DocRun[]
    heading: boolean
    bullet: boolean
    line: Line
    /** Where the bullet's own text starts, so its wrapped lines can be recognised. */
    indent: number
}

/**
 * Wrapped lines are rejoined only when the line above ran to the column's right edge.
 * Guessing from vertical spacing alone fuses a job title onto the line beneath it.
 */
function shouldJoin(previous: Draft, line: Line, columnRight: number, bullet: boolean): boolean {
    if (previous.heading) return false
    const gap = line.y - previous.line.y
    if (gap > previous.line.size * 1.9 || gap <= 0) return false

    if (previous.bullet) {
        return !bullet && line.left >= previous.indent - previous.line.size * 0.4
    }
    if (bullet) return false
    return previous.line.right >= columnRight - previous.line.size * 1.6
}

export function itemsToParagraphs(pages: PlacedItem[][]): {
    blocks: DocParagraph[]
    headingCount: number
} {
    const allSizes = pages.flatMap(page => page.map(item => item.size))
    const body = median(allSizes) || 10

    const blocks: DocParagraph[] = []
    let headingCount = 0

    pages.forEach(page => {
        columns(page).forEach(group => {
            const lines = toLines(group).filter(line => !PAGE_FURNITURE.test(lineText(line)))
            if (!lines.length) return
            const columnRight = median(lines.map(line => line.right))

            let draft: Draft | null = null
            function flush(): void {
                if (!draft) return
                if (draft.heading) headingCount += 1
                blocks.push(paragraphOf(draft.runs, draft.heading, draft.bullet))
                draft = null
            }

            lines.forEach(line => {
                const raw = lineRuns(line)
                const text = raw
                    .map(run => run.text)
                    .join('')
                    .trim()
                if (!text) return

                const bullet = BULLET.test(text)
                const runs = bullet ? stripBullet(raw) : raw
                const heading =
                    !bullet &&
                    text.length < 60 &&
                    (line.size >= body * 1.18 || (allBold(line) && line.right < columnRight))

                if (draft && !heading && shouldJoin(draft, line, columnRight, bullet)) {
                    draft.runs.push({ text: ' ', bold: false, italic: false }, ...runs)
                    draft.line = line
                    return
                }
                flush()
                draft = {
                    runs,
                    heading,
                    bullet,
                    line,
                    indent: bullet ? bulletIndent(line) : line.left
                }
            })
            flush()
        })
    })

    // The first heading of the document is the author's name, not a section: left as a
    // heading it would swallow the job title and the contact line into a group of its own.
    const first = blocks[0]
    if (first?.style === 'heading1') {
        first.style = 'title'
        headingCount -= 1
    }

    return { blocks, headingCount }
}

function bulletIndent(line: Line): number {
    const second = line.items[1]
    return second && second.x - line.left < line.size * 3 ? second.x : line.left + line.size
}

function lineText(line: Line): string {
    return line.items
        .map(item => item.text)
        .join('')
        .trim()
}
