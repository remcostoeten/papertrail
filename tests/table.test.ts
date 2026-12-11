import { describe, expect, it } from 'vite-plus/test'
import { migrate } from '@/core/state'
import {
    emptyCells,
    flatValueText,
    flatValues,
    tableLayout,
    tableMode,
    tableText
} from '@/core/table'
import type { MatrixSection, Resume } from '@/core/types'

function section(over: Partial<MatrixSection> = {}): MatrixSection {
    return {
        id: 's1',
        type: 'matrix',
        title: 'Skills',
        visible: true,
        columns: [],
        rows: [],
        ...over
    }
}

describe('list mode', () => {
    it('reads two cells and joins the last one on commas', () => {
        const sec = section({
            rows: [{ id: 'r1', cells: ['Frontend', 'TypeScript, React,  CSS'] }]
        })
        const layout = tableLayout(sec)

        expect(layout.mode).toBe('list')
        expect(layout.count).toBe(2)
        expect(layout.header).toBeNull()
        expect(layout.lines[0]?.cells.map(c => c.text)).toEqual([
            'Frontend',
            'TypeScript · React · CSS'
        ])
    })

    it('bolds the label cell only', () => {
        const sec = section({ rows: [{ id: 'r1', cells: ['Frontend', 'React'] }] })
        expect(tableLayout(sec).lines[0]?.cells.map(c => c.bold)).toEqual([true, false])
    })

    it('keeps a row that has values but no label, and drops a fully empty one', () => {
        const sec = section({
            rows: [
                { id: 'r1', cells: ['', 'Accessibility'] },
                { id: 'r2', cells: ['', '  '] }
            ]
        })
        const layout = tableLayout(sec)

        expect(layout.lines).toHaveLength(1)
        expect(layout.lines[0]?.cells[0]?.text).toBe('')
    })
})

describe('table mode', () => {
    const sec = section({
        columns: [
            { id: 'c1', label: '', weight: 2 },
            { id: 'c2', label: 'Level' },
            { id: 'c3', label: 'Experience', align: 'right' }
        ],
        rows: [
            { id: 'r1', kind: 'subhead', cells: ['Focus'] },
            { id: 'r2', cells: ['SAP IBP', 'Senior', '6+ years'] }
        ]
    })

    it('switches mode as soon as a column is declared', () => {
        expect(tableMode(sec)).toBe('table')
        expect(tableLayout(sec).count).toBe(3)
    })

    it('carries weights and alignment through', () => {
        const layout = tableLayout(sec)
        expect(layout.weights).toEqual([2, 1, 1])
        expect(layout.aligns).toEqual(['left', 'left', 'right'])
    })

    it('prints a header when any column is named', () => {
        expect(tableLayout(sec).header).toEqual(['', 'Level', 'Experience'])
        expect(tableLayout(section({ columns: [{ id: 'c1', label: '' }] })).header).toBeNull()
    })

    it('leaves cells verbatim rather than splitting them on commas', () => {
        const commas = section({
            columns: [
                { id: 'c1', label: 'A' },
                { id: 'c2', label: 'B' }
            ],
            rows: [{ id: 'r1', cells: ['x', 'one, two'] }]
        })
        expect(tableLayout(commas).lines[0]?.cells[1]?.text).toBe('one, two')
    })

    it('gives a subhead one full-width cell', () => {
        const line = tableLayout(sec).lines[0]
        expect(line?.subhead).toBe(true)
        expect(line?.cells).toHaveLength(1)
        expect(line?.cells[0]).toEqual({ text: 'Focus', align: 'left', bold: true })
    })

    it('pads a short row out to the column count', () => {
        const short = section({
            columns: [
                { id: 'c1', label: 'A' },
                { id: 'c2', label: 'B' },
                { id: 'c3', label: 'C' }
            ],
            rows: [{ id: 'r1', cells: ['only'] }]
        })
        expect(tableLayout(short).lines[0]?.cells.map(c => c.text)).toEqual(['only', '', ''])
    })
})

describe('flattened table', () => {
    const sec = section({
        columns: [
            { id: 'c1', label: '', weight: 2 },
            { id: 'c2', label: 'Level' },
            { id: 'c3', label: '', align: 'right' }
        ],
        rows: [
            { id: 'r1', kind: 'subhead', cells: ['Focus'] },
            { id: 'r2', cells: ['SAP IBP', 'Senior', '6+ years'] },
            { id: 'r3', cells: ['Kinaxis', '', '2 years'] }
        ]
    })

    it('reads as the labelled list, one line per row, with headers folded into the values', () => {
        const layout = tableLayout(sec, { flatten: true })
        expect(layout.mode).toBe('list')
        expect(layout.count).toBe(2)
        expect(layout.header).toBeNull()
        expect(layout.lines.map(line => line.cells.map(cell => cell.text))).toEqual([
            ['Focus'],
            ['SAP IBP', 'Level: Senior · 6+ years'],
            ['Kinaxis', '2 years']
        ])
        expect(layout.lines[1]?.cells[0]?.bold).toBe(true)
    })

    it('keeps the cell index on each value so an editor can target it', () => {
        const row = sec.rows[1]
        if (!row) throw new Error('no row')
        expect(flatValues(sec, row).map(value => value.index)).toEqual([1, 2])
        expect(flatValueText(flatValues(sec, row))).toBe('Level: Senior · 6+ years')
    })

    it('leaves a list-mode section untouched', () => {
        const list = section({ rows: [{ id: 'r1', cells: ['Frontend', 'TypeScript, React'] }] })
        expect(tableLayout(list, { flatten: true })).toEqual(tableLayout(list))
    })
})

describe('helpers', () => {
    it('sizes a new row to the section', () => {
        expect(emptyCells(section())).toEqual(['', ''])
        expect(
            emptyCells(
                section({
                    columns: [
                        { id: 'c1', label: 'A' },
                        { id: 'c2', label: 'B' },
                        { id: 'c3', label: 'C' }
                    ]
                })
            )
        ).toEqual(['', '', ''])
    })

    it('collects column labels and every cell for the glyph scan', () => {
        const sec = section({
            columns: [{ id: 'c1', label: 'Niveau' }],
            rows: [{ id: 'r1', cells: ['Ökonomie'] }]
        })
        expect(tableText(sec)).toEqual(['Niveau', 'Ökonomie'])
    })
})

describe('migration', () => {
    it('folds a legacy label/values row into cells', () => {
        const legacy = {
            personal: { name: '', title: '', contacts: [{ id: 'c', label: 'Email', value: '' }] },
            sections: [
                {
                    id: 's1',
                    type: 'matrix',
                    title: 'Skills',
                    visible: true,
                    rows: [{ id: 'r1', label: 'Frontend', values: 'React, CSS' }]
                }
            ],
            settings: { template: 'classic', lang: 'en', pageSize: 'a4', margin: 'normal' }
        } as unknown as Resume

        const sec = migrate(legacy).sections[0] as MatrixSection

        expect(sec.columns).toEqual([])
        expect(sec.rows[0]?.cells).toEqual(['Frontend', 'React, CSS'])
        expect('label' in (sec.rows[0] ?? {})).toBe(false)
        expect('values' in (sec.rows[0] ?? {})).toBe(false)
    })

    it('leaves an already-migrated section alone', () => {
        const current = {
            personal: { name: '', title: '', contacts: [{ id: 'c', label: 'Email', value: '' }] },
            sections: [
                section({
                    columns: [{ id: 'c1', label: 'Level' }],
                    rows: [{ id: 'r1', cells: ['Senior'] }]
                })
            ],
            settings: { template: 'classic', lang: 'en', pageSize: 'a4', margin: 'normal' }
        } as unknown as Resume

        const sec = migrate(current).sections[0] as MatrixSection

        expect(sec.columns).toEqual([{ id: 'c1', label: 'Level' }])
        expect(sec.rows[0]?.cells).toEqual(['Senior'])
    })
})
