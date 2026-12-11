// @vitest-environment jsdom
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vite-plus/test'
import { buildPdfDoc } from '@/pdf/build-doc'
import { createFontSet } from '@/pdf/fonts'
import { serializePdf } from '@/pdf/serialize'
import type { Settings } from '@/core/types'
import { fixture, withMatrix, withRichText, withTable } from './helpers/fixture'
import { loadTestFonts } from './helpers/fonts'

/**
 * Set UPDATE_GOLDEN=1 to rewrite the reference files after an intentional change.
 * Indexed access, because Vite statically substitutes dotted `process.env.X` reads.
 */
const UPDATE = process.env['UPDATE_GOLDEN'] === '1'

type Case = {
    name: string
    settings: Partial<Settings>
    rich?: boolean
    matrix?: boolean
    table?: boolean
}

const CASES: Case[] = [
    {
        name: 'classic-serif-medium-normal',
        settings: { template: 'classic', font: 'serif', size: 'm', spacing: 'normal' }
    },
    {
        name: 'split-mix-large-relaxed-custom-accent',
        settings: {
            template: 'split',
            font: 'mix',
            size: 'l',
            spacing: 'relaxed',
            accent: '#7c3aed'
        }
    },
    {
        name: 'ledger-sans-small-compact',
        settings: { template: 'ledger', font: 'sans', size: 's', spacing: 'compact' }
    },
    {
        name: 'plain-ats-with-rich-text',
        settings: { template: 'plain', font: 'serif', size: 'm', spacing: 'normal' },
        rich: true
    },
    {
        name: 'latex-serif-medium-normal',
        settings: { template: 'latex', font: 'serif', size: 'm', spacing: 'normal' },
        rich: true
    },
    {
        name: 'compact-sans-small-compact',
        settings: { template: 'compact', font: 'sans', size: 's', spacing: 'compact' },
        rich: true
    },
    {
        name: 'classic-matrix-section',
        settings: { template: 'classic', font: 'serif', size: 'm', spacing: 'normal' },
        matrix: true
    },
    {
        name: 'latex-matrix-section',
        settings: { template: 'latex', font: 'serif', size: 'm', spacing: 'normal' },
        matrix: true
    },
    {
        name: 'classic-table-section',
        settings: { template: 'classic', font: 'serif', size: 'm', spacing: 'normal' },
        table: true
    },
    {
        name: 'compact-table-section',
        settings: { template: 'compact', font: 'sans', size: 's', spacing: 'compact' },
        table: true
    },
    {
        name: 'plain-table-section',
        settings: { template: 'plain', font: 'serif', size: 'm', spacing: 'normal' },
        table: true
    }
]

function render(testCase: Case): Uint8Array {
    const base = fixture(testCase.settings)
    const withRich = testCase.rich ? withRichText(base) : base
    const withCells = testCase.matrix ? withMatrix(withRich) : withRich
    const state = testCase.table ? withTable(withCells) : withCells
    const fonts = createFontSet()
    return serializePdf(buildPdfDoc(state, null, fonts), null, {
        title: 'Sam de Vries — Frontend Developer',
        author: 'Sam de Vries',
        subject: 'Frontend Developer',
        lang: 'en'
    })
}

/**
 * Plain path join rather than `new URL(..., import.meta.url)`: Vite rewrites that pattern
 * as its asset idiom, and under jsdom the global URL is not the one fileURLToPath accepts.
 */
function goldenPath(name: string): string {
    return join(process.cwd(), 'tests', 'golden', `${name}.pdf`)
}

beforeAll(loadTestFonts)

describe.each(CASES)('$name', testCase => {
    let bytes: Uint8Array
    let pdf: string

    beforeAll(() => {
        bytes = render(testCase)
        pdf = Buffer.from(bytes).toString('latin1')
    })

    it('matches the golden file byte for byte', () => {
        const path = goldenPath(testCase.name)
        if (UPDATE) {
            writeFileSync(path, bytes)
            return
        }
        expect(Buffer.from(bytes).equals(readFileSync(path))).toBe(true)
    })

    it('is structurally a valid PDF 1.7', () => {
        expect(pdf.startsWith('%PDF-1.7\n')).toBe(true)
        expect(pdf.endsWith('%%EOF')).toBe(true)
    })

    it('points startxref at the real xref table', () => {
        const match = /startxref\n(\d+)\n%%EOF$/.exec(pdf)
        expect(match).not.toBeNull()
        const offset = Number(match?.[1])
        expect(pdf.slice(offset, offset + 4)).toBe('xref')
    })

    it('declares an A4 MediaBox on every page', () => {
        const boxes = pdf.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) ?? []
        const pages = pdf.match(/\/Type \/Page[^s]/g) ?? []
        expect(boxes.length).toBe(pages.length)
        expect(pages.length).toBeGreaterThan(0)
    })

    it('embeds every font it draws with as a subsetted CID font', () => {
        const fonts = [...pdf.matchAll(/\/Subtype \/Type0 \/BaseFont \/([A-Z]{6}\+[\w-]+)/g)]
        expect(fonts.length).toBeGreaterThan(0)
        fonts.forEach(match => {
            expect(pdf).toContain(`/FontName /${match[1]}`)
        })
        expect(pdf).toContain('/FontFile2')
        expect(pdf).toContain('/Encoding /Identity-H')
        // No base-14 fallback may survive; the vendored faces are the only ones used.
        expect(pdf).not.toContain('/BaseFont /Helvetica')
        expect(pdf).not.toContain('/BaseFont /Times-Roman')
    })

    it('ships a ToUnicode CMap for every embedded font', () => {
        const type0 = (pdf.match(/\/Subtype \/Type0/g) ?? []).length
        const toUnicode = (pdf.match(/\/ToUnicode \d+ 0 R/g) ?? []).length
        expect(toUnicode).toBe(type0)
    })

    it('is a tagged PDF with a document language', () => {
        expect(pdf).toContain('/MarkInfo << /Marked true >>')
        expect(pdf).toContain('/StructTreeRoot')
        expect(pdf).toContain('/Lang (en)')
        expect(pdf).toContain('/ViewerPreferences << /DisplayDocTitle true >>')
        expect(pdf).toMatch(/\/Type \/StructElem \/S \/H1/)
        expect(pdf).toMatch(/\/Type \/StructElem \/S \/H2/)
    })

    it('gives every page a StructParents key matching a ParentTree entry', () => {
        const pages = (pdf.match(/\/StructParents (\d+)/g) ?? []).map(m => Number(m.split(' ')[1]))
        expect(pages.length).toBeGreaterThan(0)
        const nums = /\/Nums \[([\s\S]*?)\]\s*>>/.exec(pdf)?.[1] ?? ''
        pages.forEach(key => {
            expect(new RegExp(`(^|\\s)${key} [\\[\\d]`).test(nums)).toBe(true)
        })
    })

    it('balances every marked-content sequence', () => {
        const opens = (pdf.match(/(BDC|BMC)\b/g) ?? []).length
        const closes = (pdf.match(/\bEMC\b/g) ?? []).length
        expect(closes).toBe(opens)
    })

    it('gives the ParentTree one entry per MCID actually drawn on the page', () => {
        const nums = /\/Nums \[([\s\S]*?)\]\s*>>/.exec(pdf)?.[1] ?? ''
        const streams = [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m => m[1] ?? '')

        ;(pdf.match(/\/StructParents (\d+)/g) ?? []).forEach(match => {
            const key = Number(match.split(' ')[1])
            const entry = new RegExp(`(?:^|\\s)${key} \\[([^\\]]*)\\]`).exec(nums)?.[1] ?? ''
            const refs = (entry.match(/\d+ 0 R/g) ?? []).length

            // The content stream carrying MCID 0..refs-1 is the one for this page.
            const drawn = streams
                .map(s => new Set([...s.matchAll(/\/MCID (\d+)/g)].map(m => Number(m[1]))).size)
                .filter(count => count === refs)
            expect(refs).toBeGreaterThan(0)
            expect(drawn.length).toBeGreaterThan(0)
        })
    })

    it('marks decorative fills as artifacts rather than content', () => {
        expect(pdf).toContain('/Artifact BMC')
        // Nothing may be drawn outside a marked-content sequence.
        expect(pdf).not.toMatch(/\nBT \/[\w-]+ [\d.]+ Tf[^]*?\nEMC\nEMC/)
    })

    it('does not nest artifacts inside tagged content', () => {
        const stack: ('artifact' | 'tagged')[] = []
        const invalid = [
            ...pdf.matchAll(/\/Artifact BMC|\/[A-Za-z0-9]+ << \/MCID \d+ >> BDC|\bEMC\b/g)
        ].some(match => {
            if (match[0] === 'EMC') {
                stack.pop()
                return false
            }
            const kind = match[0].startsWith('/Artifact') ? 'artifact' : 'tagged'
            const nested = stack.length > 0 && stack.at(-1) !== kind
            stack.push(kind)
            return nested
        })
        expect(invalid).toBe(false)
    })

    it('declares an object count matching the xref entries', () => {
        const size = Number(/\/Size (\d+)/.exec(pdf)?.[1])
        const entries = (pdf.match(/^\d{10} 00000 n $/gm) ?? []).length
        expect(entries).toBe(size - 1)
    })

    it('gives every xref offset the byte position of its object', () => {
        const table = /xref\n0 \d+\n0000000000 65535 f \n([\s\S]*?)trailer/.exec(pdf)?.[1] ?? ''
        const offsets = [...table.matchAll(/^(\d{10}) 00000 n $/gm)].map(m => Number(m[1]))
        expect(offsets.length).toBeGreaterThan(0)
        offsets.forEach((offset, i) => {
            expect(pdf.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true)
        })
    })
})

describe('plain-ats-with-rich-text', () => {
    let pdf: string

    beforeAll(() => {
        pdf = Buffer.from(render(CASES[3] as Case)).toString('latin1')
    })

    it('keeps the external link as a URI annotation', () => {
        expect(pdf).toContain('/Subtype /Link')
        expect(pdf).toContain('/S /URI /URI (https://example.com/work)')
    })

    it('tags the annotation so it is reachable from the structure tree', () => {
        expect(pdf).toMatch(/\/StructParent \d+/)
        expect(pdf).toContain('/Type /OBJR')
        expect(pdf).toMatch(/\/Type \/StructElem \/S \/Link/)
    })

    it('tags the bullet list as a list', () => {
        expect(pdf).toMatch(/\/Type \/StructElem \/S \/L\b/)
        expect(pdf).toMatch(/\/Type \/StructElem \/S \/LI\b/)
        expect(pdf).toMatch(/\/Type \/StructElem \/S \/LBody\b/)
    })

    it('draws the rich text with the bold and italic faces', () => {
        expect(pdf).toMatch(/\/source-serif-4-bold [\d.]+ Tf/)
        expect(pdf).toMatch(/\/source-serif-4-italic [\d.]+ Tf/)
    })
})
