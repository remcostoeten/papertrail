import { describe, expect, it } from 'vitest'
import { AFM_WIDTHS, FIRST_CHAR } from '@/pdf/afm-widths'
import type { PdfFontKey } from '@/pdf/afm-widths'
import { BASE_NAMES, FONT_ORDER, fontName, fontWidths, styleIndex, textWidth } from '@/pdf/metrics'
import { toWin } from '@/pdf/encoding'

const KEYS = FONT_ORDER as readonly PdfFontKey[]

describe('AFM_WIDTHS', () => {
  it('covers all eight base-14 faces', () => {
    expect(Object.keys(AFM_WIDTHS).sort()).toEqual([...KEYS].sort())
  })

  it('has one entry per WinAnsi code 32-255', () => {
    for (const key of KEYS) {
      expect(AFM_WIDTHS[key]).toHaveLength(256 - FIRST_CHAR)
    }
  })

  it('assigns a positive width to every assigned code', () => {
    const unassigned = new Set([127, 129, 141, 143, 144, 157])
    for (const key of KEYS) {
      const row = AFM_WIDTHS[key]
      for (let code = FIRST_CHAR; code < 256; code++) {
        if (unassigned.has(code)) continue
        expect(row[code - FIRST_CHAR], `${key} code ${code}`).toBeGreaterThan(0)
      }
    }
  })

  it('matches known Adobe metrics', () => {
    expect(AFM_WIDTHS.times0[0]).toBe(250) // Times-Roman space
    expect(AFM_WIDTHS.times0['W'.charCodeAt(0) - FIRST_CHAR]).toBe(944)
    expect(AFM_WIDTHS.helv0[0]).toBe(278) // Helvetica space
    expect(AFM_WIDTHS.helv0['W'.charCodeAt(0) - FIRST_CHAR]).toBe(944)
    expect(AFM_WIDTHS.helv1['W'.charCodeAt(0) - FIRST_CHAR]).toBe(944) // Helvetica-Bold
  })

  it('gives Helvetica digits a uniform advance so columns line up', () => {
    const row = AFM_WIDTHS.helv0
    const digits = '0123456789'.split('').map(d => row[d.charCodeAt(0) - FIRST_CHAR])
    expect(new Set(digits).size).toBe(1)
  })
})

describe('fontName', () => {
  it('numbers the resources F1..F8 in FONT_ORDER sequence', () => {
    expect(fontName('times', 0)).toBe('F1')
    expect(fontName('times', 3)).toBe('F4')
    expect(fontName('helv', 0)).toBe('F5')
    expect(fontName('helv', 3)).toBe('F8')
  })

  it('gives every face a distinct resource name', () => {
    const names = KEYS.map(k =>
      fontName(k.slice(0, -1) as 'times' | 'helv', Number(k.slice(-1)) as 0),
    )
    expect(new Set(names).size).toBe(KEYS.length)
  })
})

describe('styleIndex', () => {
  it('packs bold and italic into the base-14 style order', () => {
    expect(styleIndex(false, false)).toBe(0)
    expect(styleIndex(true, false)).toBe(1)
    expect(styleIndex(false, true)).toBe(2)
    expect(styleIndex(true, true)).toBe(3)
  })

  it('indexes BASE_NAMES consistently for both families', () => {
    expect(BASE_NAMES.times[styleIndex(true, true)]).toBe('Times-BoldItalic')
    expect(BASE_NAMES.helv[styleIndex(true, false)]).toBe('Helvetica-Bold')
  })
})

describe('textWidth', () => {
  it('is zero for the empty string', () => {
    expect(textWidth('', 'times', 0, 12)).toBe(0)
  })

  it('scales linearly with point size', () => {
    const at12 = textWidth('Engineer', 'times', 0, 12)
    expect(textWidth('Engineer', 'times', 0, 24)).toBeCloseTo(at12 * 2, 6)
  })

  it('sums the AFM advances', () => {
    // Helvetica space is 278/1000 em, so four spaces at 10pt is 11.12pt.
    expect(textWidth('    ', 'helv', 0, 10)).toBeCloseTo(11.12, 6)
  })

  it('adds tracking once per character', () => {
    const plain = textWidth('abc', 'helv', 0, 10)
    expect(textWidth('abc', 'helv', 0, 10, 0.5)).toBeCloseTo(plain + 1.5, 6)
  })

  it('makes bold at least as wide as regular for a typical word', () => {
    expect(textWidth('Experience', 'helv', 1, 11)).toBeGreaterThan(
      textWidth('Experience', 'helv', 0, 11),
    )
  })

  it('measures WinAnsi-folded accented text without falling back', () => {
    const width = textWidth(toWin('café'), 'times', 0, 11)
    expect(width).toBeGreaterThan(0)
    expect(width).toBeCloseTo(textWidth(toWin('cafe'), 'times', 0, 11), 6)
  })

  it('is deterministic and independent of installed system fonts', () => {
    expect(textWidth('Papertrail', 'times', 0, 12)).toBe(textWidth('Papertrail', 'times', 0, 12))
  })
})

describe('fontWidths', () => {
  it('returns the table the serializer writes as /Widths', () => {
    expect(fontWidths('times', 0)).toBe(AFM_WIDTHS.times0)
    expect(fontWidths('helv', 3)).toBe(AFM_WIDTHS.helv3)
  })
})
