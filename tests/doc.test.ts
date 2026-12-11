import { beforeAll, describe, expect, it } from 'vite-plus/test'
import { beginContent, closeElem, endContent, ensure, fillRect, newDoc, openElem } from '@/pdf/doc'
import type { Column, MarkRef, PdfDoc } from '@/pdf/doc'
import { createFontSet } from '@/pdf/fonts'
import { DEFAULT_GEOMETRY as GEO, MARGINS, PAGE_SIZES, pageGeometry } from '@/pdf/page'
import { loadTestFonts } from './helpers/fonts'

function column(): Column {
    return { page: 0, x: GEO.ml, y: GEO.topY, w: GEO.contentW }
}

function doc(): PdfDoc {
    return newDoc(createFontSet(), GEO)
}

beforeAll(loadTestFonts)

describe('page geometry', () => {
    it('defaults to A4 in PostScript points', () => {
        expect(GEO.w).toBeCloseTo(595.28, 2)
        expect(GEO.h).toBeCloseTo(841.89, 2)
    })

    it('offers US Letter as the other page size', () => {
        const letter = pageGeometry('letter', 'normal')
        expect(letter.w).toBe(612)
        expect(letter.h).toBe(792)
    })

    it('derives the content box from the margins', () => {
        expect(GEO.topY).toBeCloseTo(GEO.h - GEO.mt, 5)
        expect(GEO.contentW).toBeCloseTo(GEO.w - GEO.ml - GEO.mr, 5)
    })

    it('widens the content box as the margin narrows', () => {
        const narrow = pageGeometry('a4', 'narrow')
        const wide = pageGeometry('a4', 'wide')
        expect(narrow.contentW).toBeGreaterThan(wide.contentW)
        expect(narrow.ml).toBe(MARGINS.narrow.x)
        expect(wide.h).toBe(PAGE_SIZES.a4.h)
    })
})

describe('newDoc', () => {
    it('starts with exactly one empty page', () => {
        const d = doc()
        expect(d.pages).toHaveLength(1)
        expect(d.pages[0]).toEqual({ ops: [], bg: [], links: [], nextMcid: 0 })
    })

    it('grows on demand and keeps intermediate pages', () => {
        const d = doc()
        d.page(3)
        expect(d.pages).toHaveLength(4)
    })

    it('returns the same object for repeat access', () => {
        const d = doc()
        d.page(1).ops.push('marker')
        expect(d.page(1).ops).toEqual(['marker'])
        expect(d.pages).toHaveLength(2)
    })
})

describe('ensure', () => {
    it('stays on the page when the block fits', () => {
        const d = doc()
        const col = column()
        expect(ensure(d, col, 100)).toBe(false)
        expect(col.page).toBe(0)
        expect(col.y).toBe(GEO.topY)
        expect(d.pages).toHaveLength(1)
    })

    it('breaks to a fresh page and resets the cursor when it does not fit', () => {
        const d = doc()
        const col = column()
        col.y = GEO.mb + 10
        expect(ensure(d, col, 50)).toBe(true)
        expect(col.page).toBe(1)
        expect(col.y).toBe(GEO.topY)
        expect(d.pages).toHaveLength(2)
    })

    it('treats landing exactly on the bottom margin as fitting', () => {
        const d = doc()
        const col = column()
        col.y = GEO.mb + 50
        expect(ensure(d, col, 50)).toBe(false)
        expect(col.page).toBe(0)
    })
})

describe('fillRect', () => {
    it('marks decoration as an artifact so readers skip it', () => {
        const ops: string[] = []
        fillRect(ops, 10, 20.126, 30, 40, '0 0 0')
        expect(ops).toEqual(['/Artifact BMC 0 0 0 rg 10 20.13 30 40 re f EMC'])
    })
})

describe('structure tagging', () => {
    it('wraps drawing operators in a marked-content sequence', () => {
        const d = doc()
        const elem = openElem(d, 'H1')
        beginContent(d, elem, 0)
        d.page(0).ops.push('draw')
        endContent(d)
        closeElem(d)

        expect(d.page(0).ops).toEqual(['/H1 << /MCID 0 >> BDC', 'draw', 'EMC'])
        expect(d.root.kids).toEqual([
            { kind: 'elem', type: 'H1', kids: [{ kind: 'mark', page: 0, mcid: 0 }] }
        ])
    })

    it('gives each element on a page its own MCID', () => {
        const d = doc()
        const first = openElem(d, 'P')
        beginContent(d, first, 0)
        endContent(d)
        closeElem(d)
        const second = openElem(d, 'P')
        beginContent(d, second, 0)
        endContent(d)
        closeElem(d)

        expect(d.page(0).nextMcid).toBe(2)
        expect((second.kids[0] as MarkRef).mcid).toBe(1)
    })

    it('reopens the sequence on the next page when content flows across a break', () => {
        const d = doc()
        const col = column()
        col.y = GEO.mb + 10
        const elem = openElem(d, 'P')
        beginContent(d, elem, 0)
        ensure(d, col, 50)
        endContent(d)
        closeElem(d)

        expect(elem.kids).toEqual([
            { kind: 'mark', page: 0, mcid: 0 },
            { kind: 'mark', page: 1, mcid: 0 }
        ])
        expect(d.page(0).ops).toEqual(['/P << /MCID 0 >> BDC', 'EMC'])
        expect(d.page(1).ops).toEqual(['/P << /MCID 0 >> BDC', 'EMC'])
    })

    it('turns a link drawn inside an element into a tagged Link child', () => {
        const d = doc()
        const elem = openElem(d, 'P')
        beginContent(d, elem, 0)
        d.page(0).links.push({ rect: [0, 0, 10, 10], uri: 'https://example.com' })
        endContent(d)
        closeElem(d)

        expect(elem.kids).toContainEqual({
            kind: 'elem',
            type: 'Link',
            alt: 'https://example.com',
            kids: [{ kind: 'annot', page: 0, link: 0 }]
        })
    })
})
