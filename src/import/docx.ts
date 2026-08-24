import type { DocBlock, DocParagraph, DocRun, DocTable } from './types'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

function local(node: Element): string {
    return node.localName
}

function isW(node: Element, name: string): boolean {
    return node.localName === name && (node.namespaceURI === W || node.namespaceURI === null)
}

function attr(node: Element, name: string): string {
    return node.getAttributeNS(W, name) ?? node.getAttribute(`w:${name}`) ?? ''
}

function childOf(node: Element, name: string): Element | null {
    for (const child of Array.from(node.children)) {
        if (isW(child, name)) return child
    }
    return null
}

/** Maps relationship ids to their targets, so a hyperlink keeps its URL. */
export function parseRels(xml: string): Map<string, string> {
    const map = new Map<string, string>()
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    Array.from(doc.getElementsByTagName('*')).forEach(node => {
        if (local(node) !== 'Relationship') return
        const id = node.getAttribute('Id')
        const target = node.getAttribute('Target')
        if (id && target) map.set(id, target)
    })
    return map
}

function runText(run: Element): string {
    let text = ''
    Array.from(run.children).forEach(child => {
        if (isW(child, 't')) text += child.textContent ?? ''
        else if (isW(child, 'tab')) text += '\t'
        else if (isW(child, 'br')) text += '\n'
    })
    return text
}

function marked(run: Element, name: string): boolean {
    const props = childOf(run, 'rPr')
    if (!props) return false
    const mark = childOf(props, name)
    if (!mark) return false
    const value = attr(mark, 'val')
    return value !== '0' && value !== 'false'
}

function runsOf(parent: Element, rels: Map<string, string>, href?: string): DocRun[] {
    const runs: DocRun[] = []
    Array.from(parent.children).forEach(child => {
        if (isW(child, 'hyperlink')) {
            const id = child.getAttributeNS(R, 'id') ?? child.getAttribute('r:id') ?? ''
            runs.push(...runsOf(child, rels, rels.get(id) ?? href))
            return
        }
        if (isW(child, 'r')) {
            const text = runText(child)
            if (!text) return
            runs.push({
                text,
                bold: marked(child, 'b'),
                italic: marked(child, 'i'),
                ...(href ? { href } : {})
            })
            return
        }
        if (child.children.length) runs.push(...runsOf(child, rels, href))
    })
    return runs
}

function paragraphOf(node: Element, rels: Map<string, string>): DocParagraph {
    const props = childOf(node, 'pPr')
    const styleNode = props ? childOf(props, 'pStyle') : null
    const runs = runsOf(node, rels)
    return {
        kind: 'p',
        style: (styleNode ? attr(styleNode, 'val') : '').toLowerCase(),
        runs,
        text: runs
            .map(run => run.text)
            .join('')
            .trim(),
        bullet: Boolean(props && childOf(props, 'numPr'))
    }
}

function cellText(cell: Element, rels: Map<string, string>, deep = true): string {
    const lines: string[] = []
    function collect(node: Element): void {
        Array.from(node.children).forEach(child => {
            if (isW(child, 'p')) {
                const text = paragraphOf(child, rels).text.trim()
                if (text) lines.push(text)
                return
            }
            if (!deep && isW(child, 'tbl')) return
            collect(child)
        })
    }
    collect(cell)
    return lines.join('\n')
}

/** The cell's own copy, with anything belonging to a table nested inside it left out. */
function ownText(cell: Element, rels: Map<string, string>): string {
    return cellText(cell, rels, false)
}

function rowsOf(node: Element): Element[] {
    return Array.from(node.children).filter(child => isW(child, 'tr'))
}

function cellsOf(row: Element): Element[] {
    return Array.from(row.children).filter(child => isW(child, 'tc'))
}

function innerTables(cell: Element): Element[] {
    const found: Element[] = []
    function scan(node: Element): void {
        Array.from(node.children).forEach(child => {
            if (isW(child, 'tbl')) {
                found.push(child)
                return
            }
            scan(child)
        })
    }
    scan(cell)
    return found
}

function hasDrawing(cell: Element): boolean {
    return Array.from(cell.getElementsByTagName('*')).some(node => isW(node, 'drawing'))
}

/** A cell holding one table and nothing else: Word nesting a real grid inside a band. */
function nestedGrid(cell: Element, rels: Map<string, string>): Element | null {
    const inner = innerTables(cell)
    if (inner.length !== 1 || ownText(cell, rels)) return null
    return inner[0] ?? null
}

/**
 * Word nests the real grid one level down and keeps the outer row for spacing and
 * labels. Flattening that cell would fuse every inner row into one blob, so the inner
 * rows are spliced into the outer row's place instead, the outer cells riding along on
 * the first of them so a label like "Educations" still lines up with its own columns.
 *
 * How wide the two grids are relative to each other is only recoverable from `tblGrid`
 * and the span of every merged cell, so the spliced row is instead trimmed of its
 * leading blanks until it is no wider than the plain rows it has to line up under.
 */
function tableOf(node: Element, rels: Map<string, string>): DocTable {
    const rows: string[][] = []
    const all = rowsOf(node)
    const plain = all.filter(row => !cellsOf(row).some(cell => nestedGrid(cell, rels)))
    const width = Math.max(0, ...plain.map(row => cellsOf(row).length))

    all.forEach(row => {
        const cells = cellsOf(row)
        const at = cells.findIndex(cell => nestedGrid(cell, rels))
        const host = at < 0 ? null : cells[at]
        const grid = host ? nestedGrid(host, rels) : null
        if (grid) {
            const before = cells.slice(0, at).map(cell => cellText(cell, rels))
            const after = cells.slice(at + 1).map(cell => cellText(cell, rels))
            const room = width - before.length - after.length
            tableOf(grid, rels).rows.forEach((inner, i) => {
                let fitted = inner
                while (width && fitted.length > room && fitted.length > 1 && !fitted[0]) {
                    fitted = fitted.slice(1)
                }
                rows.push([...(i ? before.map(() => '') : before), ...fitted, ...after])
            })
            return
        }
        if (cells.length) rows.push(cells.map(cell => cellText(cell, rels)))
    })
    return { kind: 'table', rows }
}

const LABEL_LENGTH = 40
const PROSE_LENGTH = 120

/**
 * Word builds page furniture out of tables — a banner, a coloured section bar, a
 * two-column band — and the real content sits inside them. A table whose every row
 * carries at most one filled cell holds no columns worth keeping, so it is walked
 * through as scaffolding instead of being read as data.
 */
function isLayoutTable(node: Element, rels: Map<string, string>): boolean {
    return rowsOf(node).every(row => cellsOf(row).filter(cell => cellText(cell, rels)).length <= 1)
}

/** Rows of `label | grid`, where the label heads the grid rather than being a column of it. */
function isLabelBand(node: Element, rels: Map<string, string>): boolean {
    const rows = rowsOf(node)
    let grids = 0
    const banded = rows.every(row => {
        const [label, content] = cellsOf(row)
        if (!label || !content || cellsOf(row).length !== 2) return false
        const text = cellText(label, rels)
        if (text.length > LABEL_LENGTH || text.includes('\n')) return false
        if (nestedGrid(content, rels)) grids += 1
        return true
    })
    return banded && grids > 0
}

/** A band of body copy: nothing in it is short enough to read as a data cell. */
function isProseBand(node: Element, rels: Map<string, string>): boolean {
    const rows = rowsOf(node)
    let body = false
    const banded = rows.every(row =>
        cellsOf(row).every(cell => {
            const text = ownText(cell, rels)
            const nested = innerTables(cell).length > 0
            if (nested || text.length > PROSE_LENGTH) body = true
            return !text || text.length > LABEL_LENGTH || nested
        })
    )
    return banded && body
}

/** Word draws a picture-bulleted list as rows of `marker image | item`. */
function isBulletRow(cells: Element[], rels: Map<string, string>): boolean {
    const [marker, item] = cells
    if (cells.length !== 2 || !marker || !item) return false
    return !cellText(marker, rels) && hasDrawing(marker) && Boolean(cellText(item, rels))
}

function walk(node: Element, rels: Map<string, string>, out: DocBlock[]): void {
    Array.from(node.children).forEach(child => {
        if (isW(child, 'p')) {
            const para = paragraphOf(child, rels)
            if (para.text) out.push(para)
            return
        }
        if (isW(child, 'tbl')) {
            if (
                isLayoutTable(child, rels) ||
                isLabelBand(child, rels) ||
                isProseBand(child, rels)
            ) {
                rowsOf(child).forEach(row => {
                    const cells = cellsOf(row)
                    const bullet = isBulletRow(cells, rels)
                    const start = out.length
                    cells.forEach(cell => walk(cell, rels, out))
                    if (!bullet) return
                    out.slice(start).forEach(block => {
                        if (block.kind === 'p') block.bullet = true
                    })
                })
                return
            }
            const table = tableOf(child, rels)
            if (table.rows.length) out.push(table)
            return
        }
        walk(child, rels, out)
    })
}

/** Reads `word/document.xml` into an ordered list of paragraphs and leaf tables. */
export function parseDocument(xml: string, rels: Map<string, string> = new Map()): DocBlock[] {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    if (doc.getElementsByTagName('parsererror').length) {
        throw new Error('This Word document could not be read: its XML is malformed.')
    }
    const body = doc.documentElement ? childOf(doc.documentElement, 'body') : null
    const out: DocBlock[] = []
    walk(body ?? doc.documentElement, rels, out)
    return out
}
