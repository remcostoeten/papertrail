import type { CellAlign, MatrixRow, MatrixSection } from '@/core/types'

/**
 * How a matrix section is laid out. `list` is the labelled two-column form — a bold
 * label and a `·`-joined value list — and is what a section with no declared columns
 * renders as. `table` is a headed grid of the declared columns.
 */
export type TableMode = 'list' | 'table'

export type TableCell = {
    text: string
    align: CellAlign
    bold: boolean
}

export type TableLine = {
    row: MatrixRow
    subhead: boolean
    cells: TableCell[]
}

/**
 * The resolved shape of a matrix section, shared by both renderers so the preview and
 * the PDF cannot drift. Widths are given as weights rather than absolute sizes: each
 * renderer turns them into points or grid tracks itself.
 */
export type TableLayout = {
    mode: TableMode
    count: number
    header: string[] | null
    weights: number[]
    aligns: CellAlign[]
    lines: TableLine[]
}

export function splitList(raw: string, separator: string | RegExp = ','): string[] {
    return raw
        .split(separator)
        .map(x => x.trim())
        .filter(Boolean)
}

export function tableMode(sec: MatrixSection): TableMode {
    return sec.columns.length ? 'table' : 'list'
}

export function isSubhead(row: MatrixRow): boolean {
    return row.kind === 'subhead'
}

/** The text of a subhead row: its first cell carrying anything. */
export function subheadText(row: MatrixRow): string {
    return row.cells.find(cell => cell.trim()) ?? ''
}

/** The `·`-joined reading of a list-mode value cell. */
export function listValueText(raw: string): string {
    return splitList(raw).join(' · ')
}

function cellText(mode: TableMode, cells: string[], index: number, count: number): string {
    const raw = cells[index] ?? ''
    if (mode === 'list' && index === count - 1) return listValueText(raw)
    return raw
}

export type FlatValue = {
    /** Index of the source cell in the row, for editors that target cells. */
    index: number
    /** The column's header label, when the table declares one. */
    label: string
    text: string
}

/**
 * A table row read as one line: every cell after the first, tagged with its column header
 * so a flattened row keeps “Level: Expert” together instead of an orphan “Expert”.
 */
export function flatValues(sec: MatrixSection, row: MatrixRow): FlatValue[] {
    return row.cells
        .map((text, index) => ({ index, label: sec.columns[index]?.label.trim() ?? '', text }))
        .slice(1)
        .filter(value => value.text.trim())
}

/** The `·`-joined reading of a flattened table row's values. */
export function flatValueText(values: FlatValue[]): string {
    return values
        .map(value => (value.label ? `${value.label}: ${value.text}` : value.text))
        .join(' · ')
}

export type TableLayoutOptions = {
    /** Read a headed table as the labelled list form, one coherent line per row. */
    flatten?: boolean
}

export function tableLayout(sec: MatrixSection, options: TableLayoutOptions = {}): TableLayout {
    const native = tableMode(sec)
    const flattened = native === 'table' && options.flatten === true
    const mode: TableMode = flattened ? 'list' : native
    const count = mode === 'table' ? sec.columns.length : 2
    const weights =
        mode === 'table'
            ? sec.columns.map(col => (col.weight && col.weight > 0 ? col.weight : 1))
            : Array.from({ length: count }, () => 1)
    const aligns: CellAlign[] =
        mode === 'table'
            ? sec.columns.map(col => col.align ?? 'left')
            : Array.from({ length: count }, () => 'left')
    const header =
        mode === 'table' && sec.columns.some(col => col.label.trim())
            ? sec.columns.map(col => col.label)
            : null

    const lines: TableLine[] = []
    sec.rows.forEach(row => {
        if (isSubhead(row)) {
            const text = subheadText(row)
            if (!text) return
            lines.push({ row, subhead: true, cells: [{ text, align: 'left', bold: true }] })
            return
        }
        if (!row.cells.some(cell => cell.trim())) return
        if (flattened) {
            lines.push({
                row,
                subhead: false,
                cells: [
                    { text: row.cells[0] ?? '', align: 'left', bold: true },
                    { text: flatValueText(flatValues(sec, row)), align: 'left', bold: false }
                ]
            })
            return
        }
        lines.push({
            row,
            subhead: false,
            cells: Array.from({ length: count }, (_unused, i) => ({
                text: cellText(mode, row.cells, i, count),
                align: aligns[i] ?? 'left',
                bold: mode === 'list' && i === 0
            }))
        })
    })

    return { mode, count, header, weights, aligns, lines }
}

/** A row sized for the section, so the editor never hands a renderer a short cell array. */
export function emptyCells(sec: MatrixSection): string[] {
    return Array.from({ length: tableMode(sec) === 'table' ? sec.columns.length : 2 }, () => '')
}

/** Every piece of author text in the section, for the glyph-coverage scan. */
export function tableText(sec: MatrixSection): string[] {
    return [...sec.columns.map(col => col.label), ...sec.rows.flatMap(row => row.cells)]
}
