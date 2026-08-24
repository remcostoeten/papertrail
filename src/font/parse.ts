import { cursorAt, fixed, i16, tag, u16, u32 } from './binary'

export type TableMap = Record<string, Uint8Array>

export type FontHead = {
    unitsPerEm: number
    xMin: number
    yMin: number
    xMax: number
    yMax: number
    indexToLocFormat: number
    macStyle: number
}

export type FontMetrics = {
    ascender: number
    descender: number
    lineGap: number
    capHeight: number
    xHeight: number
    italicAngle: number
    weightClass: number
    isSerif: boolean
}

export type FontLegal = {
    copyright: string
    licenseDescription: string
    licenseUrl: string
}

export type TtfFont = {
    bytes: Uint8Array
    tables: TableMap
    head: FontHead
    metrics: FontMetrics
    numGlyphs: number
    postScriptName: string
    legal: FontLegal
    /** Byte offsets into `glyf`, `numGlyphs + 1` entries. */
    loca: Uint32Array
    glyf: Uint8Array
    /** Advance widths in font units, one per glyph. */
    advances: Uint16Array
    /** Left side bearings in font units, one per glyph. */
    lsbs: Int16Array
    cmap: Map<number, number>
}

const COMPOSITE_ARGS_ARE_WORDS = 0x0001
const COMPOSITE_HAS_SCALE = 0x0008
const COMPOSITE_MORE = 0x0020
const COMPOSITE_XY_SCALE = 0x0040
const COMPOSITE_TWO_BY_TWO = 0x0080

function readTableDirectory(bytes: Uint8Array): TableMap {
    const c = cursorAt(bytes)
    const version = u32(c)
    if (version === 0x74746366) throw new Error('TrueType collections are not supported')
    if (version !== 0x00010000 && version !== 0x74727565) {
        throw new Error(`not a TrueType outline font (sfnt version 0x${version.toString(16)})`)
    }
    const numTables = u16(c)
    c.pos += 6

    const tables: TableMap = {}
    for (let i = 0; i < numTables; i++) {
        const name = tag(c)
        c.pos += 4
        const offset = u32(c)
        const length = u32(c)
        if (offset + length > bytes.length) {
            tables[name] = bytes.subarray(offset, bytes.length)
            continue
        }
        tables[name] = bytes.subarray(offset, offset + length)
    }
    return tables
}

function required(tables: TableMap, name: string): Uint8Array {
    const table = tables[name]
    if (!table) throw new Error(`font is missing the ${name} table`)
    return table
}

function readHead(tables: TableMap): FontHead {
    const c = cursorAt(required(tables, 'head'))
    c.pos = 18
    const unitsPerEm = u16(c)
    c.pos = 36
    const xMin = i16(c)
    const yMin = i16(c)
    const xMax = i16(c)
    const yMax = i16(c)
    const macStyle = u16(c)
    c.pos = 50
    const indexToLocFormat = i16(c)
    return { unitsPerEm, xMin, yMin, xMax, yMax, indexToLocFormat, macStyle }
}

function readMetrics(tables: TableMap, head: FontHead): FontMetrics {
    const hhea = cursorAt(required(tables, 'hhea'))
    hhea.pos = 4
    let ascender = i16(hhea)
    let descender = i16(hhea)
    let lineGap = i16(hhea)

    let capHeight = 0
    let xHeight = 0
    let weightClass = 400
    let isSerif = false

    const os2 = tables['OS/2']
    if (os2 && os2.length >= 78) {
        const c = cursorAt(os2)
        const version = u16(c)
        c.pos = 4
        weightClass = u16(c)
        c.pos = 30
        // The first byte of the 10-byte PANOSE block: 2 means "Latin text".
        const panoseFamily = os2[32] ?? 0
        const panoseSerif = os2[33] ?? 0
        isSerif = panoseFamily === 2 && panoseSerif >= 2 && panoseSerif <= 10
        c.pos = 68
        const typoAscender = i16(c)
        const typoDescender = i16(c)
        if (typoAscender !== 0) {
            ascender = typoAscender
            descender = typoDescender
            c.pos = 72
            lineGap = i16(c)
        }
        if (version >= 2 && os2.length >= 90) {
            c.pos = 86
            xHeight = i16(c)
            capHeight = i16(c)
        }
    }

    if (!capHeight) capHeight = Math.round(ascender * 0.7)
    if (!xHeight) xHeight = Math.round(ascender * 0.5)

    let italicAngle = 0
    const post = tables['post']
    if (post && post.length >= 8) {
        const c = cursorAt(post)
        c.pos = 4
        italicAngle = fixed(c)
    }
    if (!italicAngle && head.macStyle & 0x02) italicAngle = -12

    return { ascender, descender, lineGap, capHeight, xHeight, italicAngle, weightClass, isSerif }
}

function readNumGlyphs(tables: TableMap): number {
    const c = cursorAt(required(tables, 'maxp'))
    c.pos = 4
    return u16(c)
}

function readNameRecord(tables: TableMap, wantedId: number): string {
    const name = tables['name']
    if (!name || name.length < 6) return ''
    const c = cursorAt(name)
    c.pos = 2
    const count = u16(c)
    const stringOffset = u16(c)

    let best = ''
    for (let i = 0; i < count; i++) {
        const platformId = u16(c)
        const encodingId = u16(c)
        c.pos += 2
        const nameId = u16(c)
        const length = u16(c)
        const offset = u16(c)
        if (nameId !== wantedId) continue

        const start = stringOffset + offset
        const slice = name.subarray(start, start + length)
        const wide = platformId === 3 || (platformId === 0 && encodingId !== 0)
        let text = ''
        if (wide) {
            for (let j = 0; j + 1 < slice.length; j += 2) {
                text += String.fromCharCode(((slice[j] ?? 0) << 8) | (slice[j + 1] ?? 0))
            }
        } else {
            for (let j = 0; j < slice.length; j++) text += String.fromCharCode(slice[j] ?? 0)
        }
        // A Windows record beats a Macintosh one when the font carries both.
        if (platformId === 3 || !best) best = text
    }
    return best
}

function readPostScriptName(tables: TableMap, fallback: string): string {
    return readNameRecord(tables, 6).replace(/[^\x21-\x7e]/g, '') || fallback
}

/**
 * The notices the OFL requires a redistributed face to carry: copyright (name id 0),
 * license description (13) and license URL (14).
 */
function readLegal(tables: TableMap): FontLegal {
    return {
        copyright: readNameRecord(tables, 0),
        licenseDescription: readNameRecord(tables, 13),
        licenseUrl: readNameRecord(tables, 14)
    }
}

function readLoca(tables: TableMap, numGlyphs: number, longFormat: boolean): Uint32Array {
    const loca = required(tables, 'loca')
    const out = new Uint32Array(numGlyphs + 1)
    const c = cursorAt(loca)
    for (let i = 0; i <= numGlyphs; i++) {
        if (longFormat) {
            if (c.pos + 4 > loca.length) break
            out[i] = u32(c)
        } else {
            if (c.pos + 2 > loca.length) break
            out[i] = u16(c) * 2
        }
    }
    return out
}

function readHmtx(
    tables: TableMap,
    numGlyphs: number
): { advances: Uint16Array; lsbs: Int16Array } {
    const hhea = cursorAt(required(tables, 'hhea'))
    hhea.pos = 34
    const numberOfHMetrics = Math.max(1, u16(hhea))

    const hmtx = required(tables, 'hmtx')
    const c = cursorAt(hmtx)
    const advances = new Uint16Array(numGlyphs)
    const lsbs = new Int16Array(numGlyphs)

    let last = 0
    for (let i = 0; i < numGlyphs; i++) {
        if (i < numberOfHMetrics) {
            if (c.pos + 4 > hmtx.length) break
            last = u16(c)
            advances[i] = last
            lsbs[i] = i16(c)
            continue
        }
        advances[i] = last
        if (c.pos + 2 > hmtx.length) continue
        lsbs[i] = i16(c)
    }
    return { advances, lsbs }
}

function readCmapFormat4(bytes: Uint8Array, start: number, out: Map<number, number>): void {
    const c = cursorAt(bytes, start + 6)
    const segCount = u16(c) / 2
    c.pos = start + 14

    const endCodes: number[] = []
    const startCodes: number[] = []
    const idDeltas: number[] = []
    const idRangeOffsets: number[] = []
    const idRangeOffsetAt: number[] = []

    for (let i = 0; i < segCount; i++) endCodes.push(u16(c))
    c.pos += 2
    for (let i = 0; i < segCount; i++) startCodes.push(u16(c))
    for (let i = 0; i < segCount; i++) idDeltas.push(i16(c))
    for (let i = 0; i < segCount; i++) {
        idRangeOffsetAt.push(c.pos)
        idRangeOffsets.push(u16(c))
    }

    for (let seg = 0; seg < segCount; seg++) {
        const first = startCodes[seg] ?? 0
        const last = endCodes[seg] ?? 0
        if (first > last || first === 0xffff) continue
        const delta = idDeltas[seg] ?? 0
        const rangeOffset = idRangeOffsets[seg] ?? 0
        const rangeAt = idRangeOffsetAt[seg] ?? 0

        for (let code = first; code <= last; code++) {
            let gid: number
            if (rangeOffset === 0) {
                gid = (code + delta) & 0xffff
            } else {
                const at = rangeAt + rangeOffset + (code - first) * 2
                if (at + 1 >= bytes.length) continue
                gid = (((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0)) & 0xffff
                if (gid !== 0) gid = (gid + delta) & 0xffff
            }
            if (gid && !out.has(code)) out.set(code, gid)
        }
    }
}

function readCmapFormat12(bytes: Uint8Array, start: number, out: Map<number, number>): void {
    const c = cursorAt(bytes, start + 12)
    const groups = u32(c)
    for (let i = 0; i < groups; i++) {
        if (c.pos + 12 > bytes.length) break
        const first = u32(c)
        const last = u32(c)
        const startGid = u32(c)
        // A pathological group would otherwise stall the parse.
        const span = Math.min(last - first, 0x10ffff)
        for (let n = 0; n <= span; n++) {
            const code = first + n
            if (!out.has(code)) out.set(code, startGid + n)
        }
    }
}

function readCmap(tables: TableMap): Map<number, number> {
    const out = new Map<number, number>()
    const cmap = tables['cmap']
    if (!cmap) return out

    const c = cursorAt(cmap)
    c.pos = 2
    const numTables = u16(c)

    let best: { score: number; offset: number } | null = null
    for (let i = 0; i < numTables; i++) {
        const platformId = u16(c)
        const encodingId = u16(c)
        const offset = u32(c)
        let score = 0
        if (platformId === 3 && encodingId === 10) score = 5
        else if (platformId === 0 && encodingId >= 4) score = 4
        else if (platformId === 3 && encodingId === 1) score = 3
        else if (platformId === 0) score = 2
        else if (platformId === 3 && encodingId === 0) score = 1
        if (score && (!best || score > best.score)) best = { score, offset }
    }
    if (!best) return out

    const format = (cmap[best.offset] ?? 0) * 256 + (cmap[best.offset + 1] ?? 0)
    if (format === 4) readCmapFormat4(cmap, best.offset, out)
    else if (format === 12) readCmapFormat12(cmap, best.offset, out)
    return out
}

export function parseTtf(bytes: Uint8Array, fallbackName = 'Embedded'): TtfFont {
    const tables = readTableDirectory(bytes)
    const head = readHead(tables)
    const numGlyphs = readNumGlyphs(tables)
    const metrics = readMetrics(tables, head)
    const { advances, lsbs } = readHmtx(tables, numGlyphs)

    return {
        bytes,
        tables,
        head,
        metrics,
        numGlyphs,
        postScriptName: readPostScriptName(tables, fallbackName),
        legal: readLegal(tables),
        loca: readLoca(tables, numGlyphs, head.indexToLocFormat === 1),
        glyf: required(tables, 'glyf'),
        advances,
        lsbs,
        cmap: readCmap(tables)
    }
}

export function glyphData(font: TtfFont, gid: number): Uint8Array {
    const start = font.loca[gid] ?? 0
    const end = font.loca[gid + 1] ?? start
    if (end <= start || end > font.glyf.length) return new Uint8Array(0)
    return font.glyf.subarray(start, end)
}

/** Component glyph ids referenced by a composite glyph, empty for simple glyphs. */
export function compositeComponents(data: Uint8Array): number[] {
    if (data.length < 10) return []
    const c = cursorAt(data)
    const numberOfContours = i16(c)
    if (numberOfContours >= 0) return []

    c.pos = 10
    const out: number[] = []
    for (;;) {
        if (c.pos + 4 > data.length) break
        const flags = u16(c)
        out.push(u16(c))
        c.pos += flags & COMPOSITE_ARGS_ARE_WORDS ? 4 : 2
        if (flags & COMPOSITE_HAS_SCALE) c.pos += 2
        else if (flags & COMPOSITE_XY_SCALE) c.pos += 4
        else if (flags & COMPOSITE_TWO_BY_TWO) c.pos += 8
        if (!(flags & COMPOSITE_MORE)) break
    }
    return out
}

/** Expands a glyph set to include every component a composite glyph depends on. */
export function closeGlyphSet(font: TtfFont, gids: Iterable<number>): Set<number> {
    const closed = new Set<number>([0])
    const queue: number[] = []

    function push(gid: number): void {
        if (gid < 0 || gid >= font.numGlyphs || closed.has(gid)) return
        closed.add(gid)
        queue.push(gid)
    }

    for (const gid of gids) push(gid)
    while (queue.length) {
        const gid = queue.pop()
        if (gid === undefined) continue
        compositeComponents(glyphData(font, gid)).forEach(push)
    }
    return closed
}
