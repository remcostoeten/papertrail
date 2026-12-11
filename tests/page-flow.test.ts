// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vite-plus/test'
import { buildPdfDoc } from '@/pdf/build-doc'
import { beginContent, endContent, keepTogether, newDoc, openElem, pageBreak } from '@/pdf/doc'
import type { Column, PdfDoc, StructElem, StructKid } from '@/pdf/doc'
import { createFontSet } from '@/pdf/fonts'
import { DEFAULT_GEOMETRY as GEO } from '@/pdf/page'
import { flowText } from '@/pdf/text'
import type { DetailEntry, Resume, Section, TemplateKey } from '@/core/types'
import { fixture } from './helpers/fixture'
import { loadTestFonts } from './helpers/fonts'

beforeAll(loadTestFonts)

const BASE = { fam: 'source-serif-4' as const, size: 11, color: '0 0 0', tc: 0 }
const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor. '

function column(): Column {
    return { page: 0, x: GEO.ml, y: GEO.topY, w: GEO.contentW }
}

/** Fills the page down to roughly `lines` of text from the bottom margin. */
function fillUntil(doc: PdfDoc, col: Column, linesLeft: number): void {
    const lineHeight = BASE.size * 1.4
    while (col.y - lineHeight * (linesLeft + 1) > GEO.mb) flowText(doc, col, 'x', BASE)
}

function pagesOf(kid: StructKid, into = new Set<number>()): Set<number> {
    if (kid.kind === 'mark' || kid.kind === 'annot') into.add(kid.page)
    else kid.kids.forEach(child => pagesOf(child, into))
    return into
}

function findAll(elem: StructElem, pred: (e: StructElem) => boolean, out: StructElem[] = []) {
    if (pred(elem)) out.push(elem)
    elem.kids.forEach(kid => {
        if (kid.kind === 'elem') findAll(kid, pred, out)
    })
    return out
}

function entry(i: number, lines: number): DetailEntry {
    return {
        id: `e${i}`,
        role: `Role ${i}`,
        org: `Org ${i}`,
        loc: 'Amsterdam',
        start: '2020',
        end: '2021',
        desc: LOREM.repeat(lines)
    }
}

function longResume(template: TemplateKey, flags: Partial<Resume['sections'][number]>): Resume {
    const resume = fixture({ template })
    resume.sections = resume.sections.map(section => {
        if (section.type !== 'experience') return section
        return {
            ...section,
            ...flags,
            entries: Array.from({ length: 14 }, (_unused, i) => entry(i, 3 + (i % 4)))
        } as typeof section
    })
    return resume
}

describe('pageBreak', () => {
    it('moves the column to the top of a fresh page', () => {
        const doc = newDoc(createFontSet(), GEO)
        const col = column()
        flowText(doc, col, 'hello', BASE)
        pageBreak(doc, col)
        expect(col.page).toBe(1)
        expect(col.y).toBe(GEO.topY)
        expect(doc.pages.length).toBe(2)
    })

    it('does nothing when the column is already at the top of a page', () => {
        const doc = newDoc(createFontSet(), GEO)
        const col = column()
        pageBreak(doc, col)
        expect(col.page).toBe(0)
        expect(doc.pages.length).toBe(1)
    })
})

describe('keepTogether', () => {
    it('leaves a block alone when it fits where it is', () => {
        const doc = newDoc(createFontSet(), GEO)
        const col = column()
        keepTogether(doc, col, () => flowText(doc, col, 'short', BASE))
        expect(col.page).toBe(0)
        expect(doc.pages.length).toBe(1)
    })

    it('rolls back a straddling block and redraws it on the next page', () => {
        const doc = newDoc(createFontSet(), GEO)
        const col = column()
        fillUntil(doc, col, 2)
        const opsBefore = doc.page(0).ops.length
        const yBefore = col.y
        const elem = openElem(doc, 'P')
        keepTogether(doc, col, () => {
            beginContent(doc, elem, col.page)
            flowText(doc, col, LOREM.repeat(8), BASE)
            endContent(doc)
        })
        expect(col.page).toBe(1)
        expect(doc.page(0).ops.length).toBe(opsBefore)
        expect(doc.page(1).ops.length).toBeGreaterThan(0)
        expect(pagesOf(elem)).toEqual(new Set([1]))
        expect(yBefore).toBeLessThan(GEO.topY)
    })

    it('does not roll back when the block started at the top of a page', () => {
        const doc = newDoc(createFontSet(), GEO)
        const col = column()
        keepTogether(doc, col, () => flowText(doc, col, LOREM.repeat(200), BASE))
        expect(doc.page(0).ops.length).toBeGreaterThan(0)
        expect(col.page).toBeGreaterThan(0)
    })

    it('restores the structure tree along with the page operators', () => {
        const doc = newDoc(createFontSet(), GEO)
        const col = column()
        fillUntil(doc, col, 1)
        const parent = openElem(doc, 'Sect')
        keepTogether(doc, col, () => {
            openElem(doc, 'P')
            flowText(doc, col, LOREM.repeat(4), BASE)
            doc.open.pop()
        })
        expect(parent.kids.length).toBe(1)
        expect(doc.open).toEqual([doc.root, parent])
    })
})

describe('section page flow in the PDF', () => {
    it('starts a section on a new page when asked', () => {
        const plain = fixture({})
        const flagged = fixture({})
        flagged.sections = flagged.sections.map(sec =>
            sec.type === 'education' ? { ...sec, pageBreak: true } : sec
        )
        const fonts = createFontSet()
        expect(buildPdfDoc(plain, null, fonts).pages.length).toBe(1)
        const doc = buildPdfDoc(flagged, null, fonts)
        expect(doc.pages.length).toBe(2)
        const education = findAll(doc.root, e => e.type === 'Sect' && e.title === 'Education')
        expect(pagesOf(education[0] as StructElem)).toEqual(new Set([1]))
        const skills = findAll(doc.root, e => e.type === 'Sect' && e.title === 'Skills')
        expect(pagesOf(skills[0] as StructElem)).toEqual(new Set([1]))
    })

    const templates: TemplateKey[] = ['classic', 'split', 'ledger', 'plain', 'latex', 'compact']

    templates.forEach(template => {
        it(`keeps entries whole across pages on the ${template} template`, () => {
            const fonts = createFontSet()
            const loose = buildPdfDoc(longResume(template, {}), null, fonts)
            const tight = buildPdfDoc(longResume(template, { keepTogether: true }), null, fonts)

            function entrySects(doc: PdfDoc): StructElem[] {
                const section = findAll(
                    doc.root,
                    e => e.type === 'Sect' && e.title === 'Experience'
                )[0]
                expect(section).toBeDefined()
                return findAll(section as StructElem, e => e.type === 'Sect' && !e.title).filter(
                    e => e !== section
                )
            }

            const looseEntries = entrySects(loose)
            const tightEntries = entrySects(tight)
            expect(looseEntries.length).toBe(14)
            expect(tightEntries.length).toBe(14)
            expect(loose.pages.length).toBeGreaterThan(1)
            if (template === 'classic')
                expect(looseEntries.some(e => pagesOf(e).size > 1)).toBe(true)
            tightEntries.forEach(e => expect(pagesOf(e).size).toBe(1))
        })
    })

    it('keeps the heading with the first entry', () => {
        const resume = fixture({})
        resume.sections = resume.sections.flatMap((sec): Section[] => {
            if (sec.type === 'summary') {
                return [{ ...sec, text: LOREM.repeat(48) }]
            }
            if (sec.type === 'experience') {
                return [{ ...sec, keepTogether: true, entries: [entry(0, 6)] }]
            }
            return [sec]
        })
        const doc = buildPdfDoc(resume, null, createFontSet())
        const heading = findAll(doc.root, e => e.type === 'H2' && e.actual === 'Experience')[0]
        const section = findAll(doc.root, e => e.type === 'Sect' && e.title === 'Experience')[0]
        expect(heading && section).toBeTruthy()
        const headingPages = pagesOf(heading as StructElem)
        const sectionPages = pagesOf(section as StructElem)
        expect(headingPages.size).toBe(1)
        expect(sectionPages).toEqual(headingPages)
    })
})
