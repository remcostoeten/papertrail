// @vitest-environment jsdom
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildPdfDoc } from '@/pdf/build-doc'
import { serializePdf } from '@/pdf/serialize'
import type { Settings } from '@/types'
import { fixture, withRichText } from './helpers/fixture'

/**
 * Set UPDATE_GOLDEN=1 to rewrite the reference files after an intentional change.
 * Indexed access, because Vite statically substitutes dotted `process.env.X` reads.
 */
const UPDATE = process.env['UPDATE_GOLDEN'] === '1'

type Case = {
  name: string
  settings: Partial<Settings>
  rich?: boolean
}

const CASES: Case[] = [
  {
    name: 'classic-serif-medium-normal',
    settings: { template: 'classic', font: 'serif', size: 'm', spacing: 'normal' },
  },
  {
    name: 'split-mix-large-relaxed-custom-accent',
    settings: {
      template: 'split',
      font: 'mix',
      size: 'l',
      spacing: 'relaxed',
      accent: '#7c3aed',
    },
  },
  {
    name: 'ledger-sans-small-compact',
    settings: { template: 'ledger', font: 'sans', size: 's', spacing: 'compact' },
  },
  {
    name: 'plain-ats-with-rich-text',
    settings: { template: 'plain', font: 'serif', size: 'm', spacing: 'normal' },
    rich: true,
  },
]

function render(testCase: Case): string {
  const base = fixture(testCase.settings)
  const state = testCase.rich ? withRichText(base) : base
  return serializePdf(buildPdfDoc(state, null), null, 'Sam de Vries')
}

/**
 * Plain path join rather than `new URL(..., import.meta.url)`: Vite rewrites that pattern
 * as its asset idiom, and under jsdom the global URL is not the one fileURLToPath accepts.
 */
function goldenPath(name: string): string {
  return join(process.cwd(), 'tests', 'golden', `${name}.pdf`)
}

describe.each(CASES)('$name', testCase => {
  const pdf = render(testCase)

  it('matches the golden file byte for byte', () => {
    const path = goldenPath(testCase.name)
    if (UPDATE) {
      writeFileSync(path, pdf, 'latin1')
      return
    }
    expect(pdf).toBe(readFileSync(path, 'latin1'))
  })

  it('is structurally a valid PDF 1.4', () => {
    expect(pdf.startsWith('%PDF-1.4\n')).toBe(true)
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

  it('embeds all eight base-14 fonts by reference', () => {
    for (const base of [
      'Times-Roman',
      'Times-Bold',
      'Times-Italic',
      'Times-BoldItalic',
      'Helvetica',
      'Helvetica-Bold',
      'Helvetica-Oblique',
      'Helvetica-BoldOblique',
    ]) {
      expect(pdf).toContain(`/BaseFont /${base}`)
    }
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
  const pdf = render(CASES[3] as Case)

  it('keeps the external link as a URI annotation', () => {
    expect(pdf).toContain('/Subtype /Link')
    expect(pdf).toContain('/S /URI /URI (https://example.com/work)')
  })

  it('draws the rich text with bold and italic faces', () => {
    expect(pdf).toMatch(/\/F2 [\d.]+ Tf/)
    expect(pdf).toMatch(/\/F3 [\d.]+ Tf/)
  })
})
