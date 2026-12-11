// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vite-plus/test'
import { importPdf } from '@/import/index'
import { readPdfText } from '@/import/pdf/index'
import { Lexer, isDict, isName, isString, stringText } from '@/import/pdf/objects'
import { buildPdfDoc } from '@/pdf/build-doc'
import { createFontSet } from '@/pdf/fonts'
import { serializePdf } from '@/pdf/serialize'
import { hasEntries } from '@/core/types'
import type { Resume } from '@/core/types'
import { fixture } from './helpers/fixture'
import { loadTestFonts } from './helpers/fonts'

function bytesOf(resume: Resume): ArrayBuffer {
    const doc = buildPdfDoc(resume, null, createFontSet())
    const out = serializePdf(doc, null, {
        title: 'Test',
        author: 'Test',
        subject: 'Resume',
        lang: 'en',
        now: 0
    })
    return new Uint8Array(out).buffer
}

function text(bytes: ArrayBuffer | string): ArrayBuffer {
    if (typeof bytes !== 'string') return bytes
    const out = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i += 1) out[i] = bytes.charCodeAt(i) & 0xff
    return out.buffer
}

/** A minimal one-page PDF with an uncompressed content stream and a base-14 font. */
function tinyPdf(content: string, extra = ''): ArrayBuffer {
    const body =
        '%PDF-1.4\n' +
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n' +
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
        `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R ${extra} >> endobj\n` +
        `4 0 obj << /Length ${String(content.length)} >> stream\n${content}\nendstream endobj\n` +
        '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> endobj\n' +
        'trailer << /Root 1 0 R >>\n%%EOF\n'
    return text(body)
}

function line(x: number, y: number, size: number, body: string): string {
    return `BT /F1 ${String(size)} Tf 1 0 0 1 ${String(x)} ${String(y)} Tm (${body}) Tj ET\n`
}

describe('pdf object syntax', () => {
    it('reads names, strings, arrays, dicts and references', () => {
        const source = text('<< /A /Name#20x /B (a\\)b) /C <414243> /D [1 2 0 R 3] /E true >>')
        const value = new Lexer(new Uint8Array(source), 0).nextObject()
        expect(isDict(value)).toBe(true)
        if (!isDict(value)) return

        expect(isName(value.get('A'), 'Name x')).toBe(true)
        const literal = value.get('B')
        expect(isString(literal) && stringText(literal)).toBe('a)b')
        const hex = value.get('C')
        expect(isString(hex) && stringText(hex)).toBe('ABC')

        const array = value.get('D')
        expect(Array.isArray(array) && array.length).toBe(3)
        expect(Array.isArray(array) && array[1]).toEqual({ kind: 'ref', num: 2, gen: 0 })
        expect(value.get('E')).toBe(true)
    })

    it('folds N G R into a reference only when R follows', () => {
        const lexer = new Lexer(new Uint8Array(text('1 0 0 1 50 700 cm')), 0)
        expect(lexer.nextObject()).toBe(1)
        expect(lexer.nextObject()).toBe(0)
        expect(lexer.nextObject()).toBe(0)
    })
})

describe('reading a hand-written pdf', () => {
    it('recovers lines, word gaps and reading order', async () => {
        const content =
            line(72, 700, 20, 'Ada Lovelace') +
            line(72, 680, 10, 'ada@example.com') +
            line(72, 640, 14, 'Experience') +
            line(72, 620, 10, 'Analytical Engine 1842 - 1843')
        const { blocks } = await readPdfText(tinyPdf(content))
        const lines = blocks.map(block => block.text)
        expect(lines).toEqual([
            'Ada Lovelace',
            'ada@example.com',
            'Experience',
            'Analytical Engine 1842 - 1843'
        ])
    })

    it('joins runs on one baseline and spaces them by their gap', async () => {
        const content =
            'BT /F1 10 Tf 1 0 0 1 72 700 Tm (Role) Tj 1 0 0 1 200 700 Tm (Company) Tj ET\n'
        const { blocks } = await readPdfText(tinyPdf(content))
        expect(blocks[0]?.text).toBe('Role Company')
    })

    it('marks a bulleted line and drops its marker', async () => {
        const content = line(72, 700, 10, 'Summary') + line(72, 680, 10, '\\267 Shipped a thing')
        const { blocks } = await readPdfText(tinyPdf(content))
        expect(blocks[1]?.bullet).toBe(true)
        expect(blocks[1]?.text).toBe('Shipped a thing')
    })

    it('reads a sidebar column after the main one', async () => {
        const wide = line(50, 760, 18, 'Grace Hopper')
        let left = ''
        let right = ''
        for (let i = 0; i < 8; i += 1) {
            left += line(50, 700 - i * 14, 10, `Main body line number ${String(i)} here`)
            right += line(400, 700 - i * 14, 10, `Sidebar ${String(i)}`)
        }
        const { blocks } = await readPdfText(tinyPdf(wide + left + right))
        const texts = blocks.map(block => block.text)
        expect(texts[0]).toBe('Grace Hopper')
        expect(texts.findIndex(entry => entry.startsWith('Main body'))).toBeLessThan(
            texts.findIndex(entry => entry.startsWith('Sidebar'))
        )
    })

    it('drops a page number', async () => {
        const content = line(72, 700, 10, 'Body text') + line(300, 40, 9, '1')
        const { blocks } = await readPdfText(tinyPdf(content))
        expect(blocks.map(block => block.text)).toEqual(['Body text'])
    })

    it('carries a link annotation onto the text it covers', async () => {
        const annots =
            '/Annots [<< /Subtype /Link /Rect [72 694 200 712] /A << /URI (https://example.com) >> >>]'
        const { blocks } = await readPdfText(tinyPdf(line(72, 700, 10, 'My site'), annots))
        expect(blocks[0]?.runs[0]?.href).toBe('https://example.com')
    })

    it('refuses an encrypted file with an actionable message', async () => {
        const source = tinyPdf(line(72, 700, 10, 'Hidden'))
        const bytes = new Uint8Array(source)
        const patched = new TextEncoder().encode('trailer << /Root 1 0 R /Encrypt 9 0 R >>\n')
        const joined = new Uint8Array(bytes.length + patched.length)
        joined.set(bytes)
        joined.set(patched, bytes.length)
        const withObject = `9 0 obj << /Filter /Standard /V 2 >> endobj\n`
        const full = new Uint8Array(joined.length + withObject.length)
        full.set(joined)
        full.set(new TextEncoder().encode(withObject), joined.length)
        await expect(readPdfText(full.buffer)).rejects.toThrow(/encrypted/i)
    })

    it('explains an image-only PDF rather than importing nothing', async () => {
        await expect(readPdfText(tinyPdf('0 0 0 rg 10 10 100 100 re f\n'))).rejects.toThrow(/scan/i)
    })

    // Nothing in a single-face PDF is bold, so no line reads as an entry title. The wording
    // has to survive that anyway.
    it('keeps a section’s wording when no entry title stands out', async () => {
        const content =
            line(72, 720, 18, 'Marie Curie') +
            line(72, 690, 13, 'EXPERIENCE') +
            line(72, 670, 10, 'Professor of Physics 1906 - 1934') +
            line(80, 654, 10, '\\267 Isolated polonium and radium.')
        const result = await importPdf(tinyPdf(content))

        const flat = JSON.stringify(result.resume)
        expect(flat).toContain('Isolated polonium and radium')
        expect(flat).toContain('Professor of Physics')
        expect(result.warnings.join(' ')).not.toMatch(/dropped/i)
    })
})

describe('round-tripping our own export', () => {
    beforeAll(loadTestFonts)

    it('recovers the name, the headings and the entries', async () => {
        const resume = fixture({ template: 'classic', font: 'serif', size: 'm' })
        const result = await importPdf(bytesOf(resume))

        expect(result.resume.personal.name).toBe(resume.personal.name)
        expect(result.resume.personal.contacts.some(field => field.value.includes('@'))).toBe(true)

        const titles = result.resume.sections.map(section => section.title.toLowerCase())
        expect(titles).toContain('experience')
        expect(titles).toContain('education')

        const experience = result.resume.sections.find(
            section => section.title.toLowerCase() === 'experience'
        )
        expect(experience && hasEntries(experience) && experience.entries.length).toBeGreaterThan(0)
    })

    it('exports a formatted one-line field as its words, with the markup resolved to faces', async () => {
        const resume = fixture({ template: 'classic', font: 'serif', size: 'm' })
        resume.personal.name = 'Sam <i>de Vries</i>'
        const experience = resume.sections.find(section => section.type === 'experience')
        const entry = experience && hasEntries(experience) ? experience.entries[0] : undefined
        if (entry && 'role' in entry) entry.role = 'Staff <u>Engineer</u>'
        const { blocks } = await readPdfText(bytesOf(resume))
        const texts = blocks.map(block => block.text)
        expect(texts).toContain('Sam de Vries')
        expect(texts.some(text => text.startsWith('Staff Engineer'))).toBe(true)
        expect(texts.join(' ')).not.toMatch(/<\/?[iu]>/)
    })

    it('reads a two-column template one column at a time', async () => {
        const resume = fixture({ template: 'split', font: 'mix', size: 'm' })
        const { blocks } = await readPdfText(bytesOf(resume))
        const texts = blocks.map(block => block.text)

        const sidebar = texts.indexOf('CONTACT')
        const main = texts.indexOf('EXPERIENCE')
        expect(sidebar).toBeGreaterThanOrEqual(0)
        expect(main).toBeGreaterThan(sidebar)
        expect(texts.indexOf('LANGUAGES')).toBeLessThan(main)
        expect(texts.some(entry => entry.includes('+31 6 1234 5678'))).toBe(true)
    })

    it('keeps the summary wording', async () => {
        const resume = fixture({ template: 'ledger', font: 'sans', size: 'm' })
        const result = await importPdf(bytesOf(resume))

        const source = resume.sections.find(section => section.type === 'summary')
        const words = (source && source.type === 'summary' ? source.text : '')
            .replace(/<[^>]+>/g, ' ')
            .split(/\s+/)
            .filter(word => word.length > 5)
            .slice(0, 4)
        expect(words.length).toBeGreaterThan(0)

        const flat = JSON.stringify(result.resume)
        words.forEach(word => expect(flat).toContain(word))
    })

    it('always warns that a PDF import is only its wording', async () => {
        const result = await importPdf(bytesOf(fixture({ template: 'classic' })))
        expect(result.warnings.join(' ')).toMatch(/layout and styling are not recoverable/)
    })
})
