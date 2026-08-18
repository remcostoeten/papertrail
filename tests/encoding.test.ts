import { describe, expect, it } from 'vitest'
import { latin1Bytes, pdfEscape, toWin, winChar } from '@/pdf/encoding'

describe('toWin', () => {
  it('passes ASCII through unchanged', () => {
    expect(toWin('Resume 2026')).toBe('Resume 2026')
  })

  it('folds tab, newline, carriage return and nbsp to a space', () => {
    expect(toWin('a\tb\nc\rd e')).toBe('a b c d e')
  })

  it('maps smart punctuation into the WinAnsi high range', () => {
    expect(toWin('’')).toBe(String.fromCharCode(146))
    expect(toWin('“”')).toBe(String.fromCharCode(147) + String.fromCharCode(148))
    expect(toWin('–—')).toBe(String.fromCharCode(150) + String.fromCharCode(151))
    expect(toWin('•')).toBe(String.fromCharCode(149))
    expect(toWin('…')).toBe(String.fromCharCode(133))
    expect(toWin('€')).toBe(String.fromCharCode(128))
  })

  it('keeps Latin-1 accented characters as-is', () => {
    expect(toWin('café Zürich naïve')).toBe('café Zürich naïve')
  })

  it('replaces glyphs no base-14 font can render with a question mark', () => {
    expect(toWin('日本語')).toBe('???')
    expect(toWin('emoji 🎉 here')).toBe('emoji ?? here')
  })
})

/** Bytes 127-160 that WinAnsi leaves unassigned; everything else in the range is punctuation. */
const UNASSIGNED = new Set([127, 129, 141, 143, 144, 157])

const NBSP = 160

describe('winChar', () => {
  it('round-trips every printable byte', () => {
    for (let code = 32; code < 256; code++) {
      if (UNASSIGNED.has(code) || code === NBSP) continue
      expect(toWin(winChar(code))).toBe(String.fromCharCode(code))
    }
  })

  it('folds nbsp to a regular space', () => {
    expect(toWin(winChar(NBSP))).toBe(' ')
  })

  it('folds the unassigned WinAnsi bytes to a question mark', () => {
    for (const code of UNASSIGNED) {
      expect(toWin(winChar(code))).toBe('?')
    }
  })
})

describe('pdfEscape', () => {
  it('escapes the delimiters that would break a PDF string literal', () => {
    expect(pdfEscape('a(b)c')).toBe('a\\(b\\)c')
    expect(pdfEscape('back\\slash')).toBe('back\\\\slash')
  })

  it('escapes control bytes as three-digit octal', () => {
    expect(pdfEscape('\x00')).toBe('\\000')
    expect(pdfEscape('\x1f')).toBe('\\037')
    expect(pdfEscape('\x7f')).toBe('\\177')
  })

  it('leaves ordinary text alone', () => {
    expect(pdfEscape('Senior Engineer, 2020-2024')).toBe('Senior Engineer, 2020-2024')
  })
})

describe('latin1Bytes', () => {
  it('emits one byte per character', () => {
    const bytes = latin1Bytes('PDF')
    expect(Array.from(bytes)).toEqual([80, 68, 70])
  })

  it('truncates to the low byte so high WinAnsi codes survive', () => {
    expect(Array.from(latin1Bytes(String.fromCharCode(0x2019)))).toEqual([0x19])
    expect(Array.from(latin1Bytes(String.fromCharCode(233)))).toEqual([233])
  })
})
