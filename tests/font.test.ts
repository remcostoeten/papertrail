import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { closeGlyphSet, compositeComponents, glyphData, parseTtf } from '@/font/parse'
import type { TtfFont } from '@/font/parse'
import { subsetByGlyphs, subsetFont, subsetTag } from '@/font/subset'
import { woffToSfnt } from '@/font/woff'
import { cursorAt, newBuf, putBytes, putU16, putUtf16, takeBytes, u16 } from '@/font/binary'
import { glyphsFor } from '@/pdf/fonts'
import type { Face } from '@/pdf/fonts'

const FONT_DIR = join(process.cwd(), 'src', 'assets', 'fonts')

function woffBytes(file: string): Uint8Array {
    return new Uint8Array(readFileSync(join(FONT_DIR, file)))
}

async function loadFace(file: string): Promise<TtfFont> {
    return parseTtf(await woffToSfnt(woffBytes(file)), 'Test')
}

/** Reads a `name` table back into `{ nameId: text }`, Windows records only. */
function nameRecords(table: Uint8Array): Map<number, string> {
    const c = cursorAt(table)
    c.pos = 2
    const count = u16(c)
    const stringOffset = u16(c)
    const out = new Map<number, string>()

    for (let i = 0; i < count; i++) {
        const platformId = u16(c)
        c.pos += 2
        c.pos += 2
        const nameId = u16(c)
        const length = u16(c)
        const offset = u16(c)
        if (platformId !== 3) continue
        const slice = table.subarray(stringOffset + offset, stringOffset + offset + length)
        let text = ''
        for (let j = 0; j + 1 < slice.length; j += 2) {
            text += String.fromCharCode(((slice[j] ?? 0) << 8) | (slice[j + 1] ?? 0))
        }
        out.set(nameId, text)
    }
    return out
}

function tableOf(sfnt: Uint8Array, wanted: string): Uint8Array {
    const view = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength)
    const numTables = view.getUint16(4)
    for (let i = 0; i < numTables; i++) {
        const at = 12 + i * 16
        const tag = String.fromCharCode(
            sfnt[at] ?? 0,
            sfnt[at + 1] ?? 0,
            sfnt[at + 2] ?? 0,
            sfnt[at + 3] ?? 0
        )
        if (tag !== wanted) continue
        const offset = view.getUint32(at + 8)
        return sfnt.subarray(offset, offset + view.getUint32(at + 12))
    }
    throw new Error(`no ${wanted} table`)
}

describe('binary', () => {
    it('round-trips utf-16 through a buffer', () => {
        const buf = newBuf(4)
        putUtf16(buf, 'Grüße — ﬁ')
        const bytes = takeBytes(buf)

        let text = ''
        for (let i = 0; i + 1 < bytes.length; i += 2) {
            text += String.fromCharCode(((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0))
        }
        expect(text).toBe('Grüße — ﬁ')
    })

    it('grows past its initial capacity', () => {
        const buf = newBuf(2)
        for (let i = 0; i < 500; i++) putU16(buf, i & 0xffff)
        const bytes = takeBytes(buf)
        expect(bytes.length).toBe(1000)

        const c = cursorAt(bytes)
        c.pos = 998
        expect(u16(c)).toBe(499)
    })

    it('pads a buffer to a four-byte boundary', () => {
        const buf = newBuf(8)
        putBytes(buf, new Uint8Array([1, 2, 3]))
        expect(takeBytes(buf).length).toBe(3)
    })
})

describe('woffToSfnt', () => {
    it('unwraps a WOFF into an sfnt whose table directory parses', async () => {
        const sfnt = await woffToSfnt(woffBytes('source-serif-4-regular.woff'))
        const view = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength)
        expect(view.getUint32(0)).toBe(0x00010000)
        expect(view.getUint16(4)).toBeGreaterThan(0)
    })

    it('passes a bare sfnt through untouched', async () => {
        const sfnt = await woffToSfnt(woffBytes('fraunces-regular.woff'))
        const again = await woffToSfnt(sfnt)
        expect(again).toEqual(sfnt)
    })
})

describe('parseTtf', () => {
    it('rejects a TrueType collection', async () => {
        const sfnt = await woffToSfnt(woffBytes('public-sans-regular.woff'))
        const collection = sfnt.slice()
        new DataView(collection.buffer).setUint32(0, 0x74746366)
        expect(() => parseTtf(collection)).toThrow(/collection/i)
    })

    it('rejects a non-TrueType sfnt version', () => {
        const bogus = new Uint8Array(64)
        new DataView(bogus.buffer).setUint32(0, 0x4f54544f)
        expect(() => parseTtf(bogus)).toThrow(/not a TrueType/i)
    })

    it('reads head, metrics and glyph count', async () => {
        const font = await loadFace('source-serif-4-regular.woff')
        expect(font.head.unitsPerEm).toBe(1000)
        expect(font.head.xMax).toBeGreaterThan(font.head.xMin)
        expect(font.numGlyphs).toBeGreaterThan(200)
        expect(font.metrics.ascender).toBeGreaterThan(0)
        expect(font.metrics.descender).toBeLessThan(0)
        expect(font.advances.length).toBe(font.numGlyphs)
        expect(font.lsbs.length).toBe(font.numGlyphs)
        expect(font.loca.length).toBe(font.numGlyphs + 1)
    })

    it('maps code points to non-zero glyph ids', async () => {
        const font = await loadFace('source-serif-4-regular.woff')
        for (const ch of 'AbcZ0189?&@ü—') {
            const gid = font.cmap.get(ch.codePointAt(0) ?? 0)
            expect(gid, `no glyph for ${ch}`).toBeGreaterThan(0)
        }
    })

    it('renders unsupported code points with a mapped fallback instead of .notdef', async () => {
        const font = await loadFace('source-serif-4-regular.woff')
        const face: Face = {
            id: 'test',
            slug: 'source-serif-4',
            style: 0,
            font,
            unitsPerEm: font.head.unitsPerEm,
            used: new Set([0]),
            toUnicode: new Map()
        }
        const glyphs = glyphsFor(face, `A${String.fromCodePoint(0xf101)}`)

        expect(glyphs.map(glyph => glyph.gid).every(gid => gid > 0)).toBe(true)
        expect(glyphs[1]?.code).toBe('?'.codePointAt(0))
        expect(face.toUnicode.get(glyphs[1]?.gid ?? 0)).toEqual(['?'.codePointAt(0)])
    })

    it('gives distinct advances to a narrow and a wide glyph', async () => {
        const font = await loadFace('source-serif-4-regular.woff')
        const iGid = font.cmap.get('i'.codePointAt(0) ?? 0) ?? 0
        const mGid = font.cmap.get('M'.codePointAt(0) ?? 0) ?? 0
        expect(font.advances[iGid]).toBeLessThan(font.advances[mGid] ?? 0)
    })

    it('reads the postScriptName from name id 6', async () => {
        const font = await loadFace('fraunces-regular.woff')
        expect(font.postScriptName).toBe('Fraunces72pt-Regular')
    })

    it('falls back to the supplied name when there is no name table', async () => {
        const sfnt = await woffToSfnt(woffBytes('fraunces-regular.woff'))
        const font = parseTtf(sfnt, 'Fallback')
        const bare = parseTtf(subsetByGlyphs(font, [font.cmap.get(0x41) ?? 0]).bytes, 'Fallback')
        expect(bare.postScriptName).toBe('Fallback')
        expect(bare.legal.copyright).toBe('')
    })

    it('returns empty glyph data for a blank glyph', async () => {
        const font = await loadFace('public-sans-regular.woff')
        const spaceGid = font.cmap.get(0x20) ?? 0
        expect(glyphData(font, spaceGid).length).toBe(0)
    })
})

describe('closeGlyphSet', () => {
    it('pulls in the components a composite glyph references', async () => {
        const font = await loadFace('source-sans-3-regular.woff')
        const aGid = font.cmap.get('a'.codePointAt(0) ?? 0) ?? 0
        const aacuteGid = font.cmap.get(0x00e1) ?? 0

        const components = compositeComponents(glyphData(font, aacuteGid))
        expect(components.length).toBeGreaterThan(0)

        const closed = closeGlyphSet(font, [aacuteGid])
        expect(closed.has(aacuteGid)).toBe(true)
        components.forEach(gid => expect(closed.has(gid)).toBe(true))
        expect(closed.has(aGid)).toBe(true)
    })

    it('always keeps glyph 0 and is idempotent', async () => {
        const font = await loadFace('source-sans-3-regular.woff')
        const once = closeGlyphSet(font, [5, 9])
        const twice = closeGlyphSet(font, once)
        expect(once.has(0)).toBe(true)
        expect([...twice].sort((a, b) => a - b)).toEqual([...once].sort((a, b) => a - b))
    })
})

describe('subsetFont', () => {
    const NAMES = { family: 'Test Family', subfamily: 'Regular' }

    it('produces a font that reparses with only the requested code points', async () => {
        const font = await loadFace('public-sans-regular.woff')
        const wanted = Array.from('Résumé 2026').map(ch => ch.codePointAt(0) ?? 0)

        const { bytes } = subsetFont(font, wanted, NAMES)
        const subset = parseTtf(bytes, 'Subset')

        expect(subset.numGlyphs).toBeLessThan(font.numGlyphs)
        new Set(wanted).forEach(cp => expect(subset.cmap.get(cp)).toBeGreaterThan(0))
        expect(subset.cmap.get('Z'.codePointAt(0) ?? 0)).toBeUndefined()
    })

    it('preserves advance widths for every glyph it keeps', async () => {
        const font = await loadFace('public-sans-regular.woff')
        const wanted = Array.from('Hamburgefonstiv').map(ch => ch.codePointAt(0) ?? 0)
        const subset = parseTtf(subsetFont(font, wanted, NAMES).bytes, 'Subset')

        wanted.forEach(cp => {
            const original = font.advances[font.cmap.get(cp) ?? 0]
            const kept = subset.advances[subset.cmap.get(cp) ?? 0]
            expect(kept, `advance drifted for ${String.fromCodePoint(cp)}`).toBe(original)
        })
    })

    it('drops code points the source font has no glyph for', async () => {
        const font = await loadFace('public-sans-regular.woff')
        const { bytes } = subsetFont(font, [0x41, 0x4e2d], NAMES)
        const subset = parseTtf(bytes, 'Subset')

        expect(subset.cmap.get(0x41)).toBeGreaterThan(0)
        expect(subset.cmap.get(0x4e2d)).toBeUndefined()
    })

    it('writes the requested family and subfamily into the name table', async () => {
        const font = await loadFace('fraunces-regular.woff')
        const { bytes } = subsetFont(font, [0x41], { family: 'Papertrail Demo', subfamily: 'Bold' })
        const names = nameRecords(tableOf(bytes, 'name'))

        expect(names.get(1)).toBe('Papertrail Demo')
        expect(names.get(2)).toBe('Bold')
        expect(names.get(4)).toBe('Papertrail Demo Bold')
    })

    it('carries the copyright and licence records through the subset', async () => {
        const font = await loadFace('source-serif-4-regular.woff')
        const { bytes } = subsetFont(font, [0x41], NAMES)
        const names = nameRecords(tableOf(bytes, 'name'))

        expect(names.get(0)).toBe(font.legal.copyright)
        expect(names.get(13)).toBe(font.legal.licenseDescription)
        expect(names.get(14)).toBe(font.legal.licenseUrl)
    })

    it('emits name records in ascending id order, as the spec requires', async () => {
        const font = await loadFace('source-serif-4-regular.woff')
        const ids = [...nameRecords(tableOf(subsetFont(font, [0x41], NAMES).bytes, 'name')).keys()]
        expect(ids).toEqual([...ids].sort((a, b) => a - b))
    })

    it('is deterministic for the same inputs', async () => {
        const font = await loadFace('fraunces-regular.woff')
        const wanted = Array.from('determinism').map(ch => ch.codePointAt(0) ?? 0)
        expect(subsetFont(font, wanted, NAMES).bytes).toEqual(subsetFont(font, wanted, NAMES).bytes)
    })
})

describe('subsetByGlyphs', () => {
    it('renumbers glyphs contiguously from zero', async () => {
        const font = await loadFace('source-sans-3-regular.woff')
        const gids = Array.from('PDF').map(ch => font.cmap.get(ch.codePointAt(0) ?? 0) ?? 0)

        const { bytes, glyphMap, order } = subsetByGlyphs(font, gids)
        expect(order[0]).toBe(0)
        gids.forEach(gid => expect(glyphMap.get(gid)).toBeLessThan(order.length))

        const subset = parseTtf(bytes, 'Subset')
        expect(subset.numGlyphs).toBe(order.length)
        gids.forEach(gid => {
            const mapped = glyphMap.get(gid) ?? 0
            expect(subset.advances[mapped]).toBe(font.advances[gid])
        })
    })

    it('omits the name table, which a PDF FontFile2 does not need', async () => {
        const font = await loadFace('source-sans-3-regular.woff')
        const { bytes } = subsetByGlyphs(font, [font.cmap.get(0x41) ?? 0])
        expect(() => tableOf(bytes, 'name')).toThrow()
        expect(() => tableOf(bytes, 'glyf')).not.toThrow()
    })
})

describe('subsetTag', () => {
    it('is six uppercase letters, stable per seed and distinct across seeds', () => {
        expect(subsetTag('source-serif-4-0')).toMatch(/^[A-Z]{6}$/)
        expect(subsetTag('source-serif-4-0')).toBe(subsetTag('source-serif-4-0'))
        expect(subsetTag('source-serif-4-0')).not.toBe(subsetTag('source-serif-4-1'))
    })
})

describe('vendored faces', () => {
    const files = readdirSync(FONT_DIR).filter(f => f.endsWith('.woff'))

    it('ships sixteen faces', () => {
        expect(files.length).toBe(16)
    })

    it.each(files)('%s carries its OFL notices', async file => {
        const font = await loadFace(file)
        expect(font.legal.copyright).not.toBe('')
        expect(font.legal.licenseDescription).toMatch(/SIL Open Font License/i)
        expect(font.legal.licenseUrl).toMatch(/https?:\/\/\S*OFL|scripts\.sil\.org/i)
    })

    it('matches the checked-in manifest', () => {
        const manifest = JSON.parse(readFileSync(join(FONT_DIR, 'manifest.json'), 'utf8')) as {
            file: string
            bytes: number
            unitsPerEm: number
        }[]

        expect(manifest.length).toBe(files.length)
        manifest.forEach(entry => {
            expect(woffBytes(entry.file).length, `${entry.file} size drifted`).toBe(entry.bytes)
            expect(entry.unitsPerEm).toBeGreaterThan(0)
        })
    })
})
