import {
    checksum,
    cursorAt,
    i16,
    newBuf,
    padTo4,
    putBytes,
    putU16,
    putU32,
    putUtf16,
    takeBytes,
    u16
} from './binary'
import type { Buf } from './binary'
import { closeGlyphSet, compositeComponents, glyphData } from './parse'
import type { FontLegal, TtfFont } from './parse'

const COMPOSITE_ARGS_ARE_WORDS = 0x0001
const COMPOSITE_HAS_SCALE = 0x0008
const COMPOSITE_MORE = 0x0020
const COMPOSITE_XY_SCALE = 0x0040
const COMPOSITE_TWO_BY_TWO = 0x0080

/** Tables carried through untouched; everything else is rebuilt or dropped. */
const COPIED_TABLES = ['cvt ', 'fpgm', 'prep']

export type SubsetResult = {
    bytes: Uint8Array
    /** Original glyph id -> glyph id in the subset. */
    glyphMap: Map<number, number>
    /** Subset glyph ids in order, so `order[newGid] === originalGid`. */
    order: number[]
}

type OutTable = {
    tag: string
    data: Uint8Array
}

function remapComposite(data: Uint8Array, glyphMap: Map<number, number>): Uint8Array {
    const copy = data.slice()
    const c = cursorAt(copy)
    const numberOfContours = i16(c)
    if (numberOfContours >= 0) return copy

    c.pos = 10
    for (;;) {
        if (c.pos + 4 > copy.length) break
        const flags = u16(c)
        const componentAt = c.pos
        const component = u16(c)
        const mapped = glyphMap.get(component) ?? 0
        copy[componentAt] = (mapped >> 8) & 0xff
        copy[componentAt + 1] = mapped & 0xff

        c.pos += flags & COMPOSITE_ARGS_ARE_WORDS ? 4 : 2
        if (flags & COMPOSITE_HAS_SCALE) c.pos += 2
        else if (flags & COMPOSITE_XY_SCALE) c.pos += 4
        else if (flags & COMPOSITE_TWO_BY_TWO) c.pos += 8
        if (!(flags & COMPOSITE_MORE)) break
    }
    return copy
}

function buildGlyfAndLoca(
    font: TtfFont,
    order: number[],
    glyphMap: Map<number, number>
): { glyf: Uint8Array; loca: Uint8Array; longLoca: boolean } {
    const parts: Uint8Array[] = []
    const offsets: number[] = [0]
    let total = 0

    order.forEach(originalGid => {
        const raw = glyphData(font, originalGid)
        const data = compositeComponents(raw).length ? remapComposite(raw, glyphMap) : raw
        parts.push(data)
        total += data.length
        // Every glyph must start on an even offset for the short loca format to stay usable.
        while (total % 4 !== 0) {
            total += 1
            parts.push(new Uint8Array(1))
        }
        offsets.push(total)
    })

    const glyf = new Uint8Array(total)
    let at = 0
    parts.forEach(part => {
        glyf.set(part, at)
        at += part.length
    })

    const longLoca = total > 0x1fffe
    const loca = newBuf((offsets.length + 1) * 4)
    offsets.forEach(offset => {
        if (longLoca) putU32(loca, offset)
        else putU16(loca, offset / 2)
    })

    return { glyf, loca: takeBytes(loca), longLoca }
}

function buildHmtx(font: TtfFont, order: number[]): Uint8Array {
    const buf = newBuf(order.length * 4)
    order.forEach(originalGid => {
        putU16(buf, font.advances[originalGid] ?? 0)
        putU16(buf, (font.lsbs[originalGid] ?? 0) & 0xffff)
    })
    return takeBytes(buf)
}

function patchedHead(font: TtfFont, longLoca: boolean): Uint8Array {
    const head = font.tables['head']
    const out = head ? head.slice(0, 54) : new Uint8Array(54)
    // checkSumAdjustment is finalised once the whole file exists.
    out[8] = 0
    out[9] = 0
    out[10] = 0
    out[11] = 0
    out[50] = 0
    out[51] = longLoca ? 1 : 0
    return out
}

function patchedHhea(font: TtfFont, numberOfHMetrics: number): Uint8Array {
    const hhea = font.tables['hhea']
    const out = hhea ? hhea.slice(0, 36) : new Uint8Array(36)
    out[34] = (numberOfHMetrics >> 8) & 0xff
    out[35] = numberOfHMetrics & 0xff
    return out
}

function buildMaxp(font: TtfFont, numGlyphs: number): Uint8Array {
    const maxp = font.tables['maxp']
    const out = maxp ? maxp.slice() : new Uint8Array(6)
    out[4] = (numGlyphs >> 8) & 0xff
    out[5] = numGlyphs & 0xff
    return out
}

function patchedOs2(font: TtfFont, codePoints: number[]): Uint8Array {
    const os2 = font.tables['OS/2']
    if (!os2 || os2.length < 78) return new Uint8Array(0)
    const out = os2.slice()
    const bmp = codePoints.filter(cp => cp <= 0xffff)
    const first = bmp.length ? Math.min(...bmp) : 0
    const last = bmp.length ? Math.max(...bmp) : 0
    out[64] = (first >> 8) & 0xff
    out[65] = first & 0xff
    out[66] = (last >> 8) & 0xff
    out[67] = last & 0xff
    return out
}

function buildPost(font: TtfFont): Uint8Array {
    const buf = newBuf(32)
    putU32(buf, 0x00030000)
    const angle = Math.round(font.metrics.italicAngle * 65536)
    putU32(buf, angle >>> 0)
    const post = font.tables['post']
    putU16(buf, post ? ((post[8] ?? 0) << 8) | (post[9] ?? 0) : 0xff64)
    putU16(buf, post ? ((post[10] ?? 0) << 8) | (post[11] ?? 0) : 50)
    putU32(buf, 0)
    putU32(buf, 0)
    putU32(buf, 0)
    putU32(buf, 0)
    putU32(buf, 0)
    return takeBytes(buf)
}

type Segment = {
    start: number
    end: number
    startGid: number
}

function contiguousSegments(pairs: [number, number][]): Segment[] {
    const segments: Segment[] = []
    pairs.forEach(([cp, gid]) => {
        const last = segments[segments.length - 1]
        if (last && cp === last.end + 1 && gid === last.startGid + (cp - last.start)) {
            last.end = cp
            return
        }
        segments.push({ start: cp, end: cp, startGid: gid })
    })
    return segments
}

function buildCmapFormat4(pairs: [number, number][]): Uint8Array {
    const segments = contiguousSegments(pairs.filter(([cp]) => cp <= 0xffff))
    segments.push({ start: 0xffff, end: 0xffff, startGid: 0 })

    const segCount = segments.length
    const buf = newBuf(16 + segCount * 8)
    const entrySelector = Math.floor(Math.log2(segCount))
    const searchRange = 2 * 2 ** entrySelector

    putU16(buf, 4)
    putU16(buf, 16 + segCount * 8)
    putU16(buf, 0)
    putU16(buf, segCount * 2)
    putU16(buf, searchRange)
    putU16(buf, entrySelector)
    putU16(buf, segCount * 2 - searchRange)

    segments.forEach(seg => putU16(buf, seg.end))
    putU16(buf, 0)
    segments.forEach(seg => putU16(buf, seg.start))
    segments.forEach(seg => {
        const delta = seg.start === 0xffff ? 1 : (seg.startGid - seg.start) & 0xffff
        putU16(buf, delta)
    })
    segments.forEach(() => putU16(buf, 0))

    return takeBytes(buf)
}

function buildCmapFormat12(pairs: [number, number][]): Uint8Array {
    const segments = contiguousSegments(pairs)
    const buf = newBuf(16 + segments.length * 12)
    putU16(buf, 12)
    putU16(buf, 0)
    putU32(buf, 16 + segments.length * 12)
    putU32(buf, 0)
    putU32(buf, segments.length)
    segments.forEach(seg => {
        putU32(buf, seg.start)
        putU32(buf, seg.end)
        putU32(buf, seg.startGid)
    })
    return takeBytes(buf)
}

function buildCmap(pairs: [number, number][]): Uint8Array {
    const sorted = [...pairs].sort((a, b) => a[0] - b[0])
    const format4 = buildCmapFormat4(sorted)
    const needsFull = sorted.some(([cp]) => cp > 0xffff)
    const format12 = needsFull ? buildCmapFormat12(sorted) : null

    const tableCount = format12 ? 2 : 1
    const headerSize = 4 + tableCount * 8
    const buf = newBuf(headerSize + format4.length + (format12?.length ?? 0))

    putU16(buf, 0)
    putU16(buf, tableCount)
    putU16(buf, 3)
    putU16(buf, 1)
    putU32(buf, headerSize)
    if (format12) {
        putU16(buf, 3)
        putU16(buf, 10)
        putU32(buf, headerSize + format4.length)
    }
    putBytes(buf, format4)
    if (format12) putBytes(buf, format12)
    return takeBytes(buf)
}

function putNameRecord(buf: Buf, nameId: number, offset: number, length: number): void {
    putU16(buf, 3)
    putU16(buf, 1)
    putU16(buf, 0x0409)
    putU16(buf, nameId)
    putU16(buf, length)
    putU16(buf, offset)
}

/**
 * Name records for a redistributed subset. The OFL requires the copyright notice and
 * licence to travel with the font, so ids 0, 13 and 14 are carried over from the
 * original face rather than rebuilt.
 */
function buildName(
    family: string,
    subfamily: string,
    postScriptName: string,
    legal: FontLegal
): Uint8Array {
    const entries: [number, string][] = [
        [1, family],
        [2, subfamily],
        [3, `${postScriptName};Papertrail`],
        [4, `${family} ${subfamily}`.trim()],
        [6, postScriptName]
    ]
    if (legal.copyright) entries.push([0, legal.copyright])
    if (legal.licenseDescription) entries.push([13, legal.licenseDescription])
    if (legal.licenseUrl) entries.push([14, legal.licenseUrl])
    entries.sort((a, b) => a[0] - b[0])

    const strings = newBuf(256)
    const placed: [number, number, number][] = []
    entries.forEach(([nameId, text]) => {
        const offset = strings.length
        putUtf16(strings, text)
        placed.push([nameId, offset, strings.length - offset])
    })

    const stringData = takeBytes(strings)
    const buf = newBuf(6 + placed.length * 12 + stringData.length)
    putU16(buf, 0)
    putU16(buf, placed.length)
    putU16(buf, 6 + placed.length * 12)
    placed.forEach(([nameId, offset, length]) => putNameRecord(buf, nameId, offset, length))
    putBytes(buf, stringData)
    return takeBytes(buf)
}

function assemble(tables: OutTable[]): Uint8Array {
    const kept = tables.filter(t => t.data.length > 0).sort((a, b) => (a.tag < b.tag ? -1 : 1))
    const count = kept.length
    const entrySelector = Math.floor(Math.log2(count))
    const searchRange = 16 * 2 ** entrySelector

    const buf = newBuf(4096)
    putU32(buf, 0x00010000)
    putU16(buf, count)
    putU16(buf, searchRange)
    putU16(buf, entrySelector)
    putU16(buf, count * 16 - searchRange)

    const directoryAt = buf.length
    kept.forEach(() => {
        putU32(buf, 0)
        putU32(buf, 0)
        putU32(buf, 0)
        putU32(buf, 0)
    })

    const placement: { offset: number; length: number }[] = []
    kept.forEach(table => {
        padTo4(buf)
        placement.push({ offset: buf.length, length: table.data.length })
        putBytes(buf, table.data)
    })
    padTo4(buf)

    const out = takeBytes(buf)
    const view = new DataView(out.buffer, out.byteOffset, out.byteLength)
    kept.forEach((table, i) => {
        const at = directoryAt + i * 16
        const spot = placement[i]
        if (!spot) return
        for (let n = 0; n < 4; n++) out[at + n] = table.tag.charCodeAt(n)
        view.setUint32(at + 4, checksum(out, spot.offset, Math.ceil(spot.length / 4) * 4))
        view.setUint32(at + 8, spot.offset)
        view.setUint32(at + 12, spot.length)
    })

    const headIndex = kept.findIndex(t => t.tag === 'head')
    const headSpot = placement[headIndex]
    if (headSpot) {
        const adjustment = (0xb1b0afba - checksum(out, 0, out.length)) >>> 0
        view.setUint32(headSpot.offset + 8, adjustment)
    }
    return out
}

export type SubsetNames = {
    family: string
    subfamily: string
}

/**
 * Builds a standalone TrueType font containing only `gids` (plus everything those
 * glyphs reference), with a `cmap` covering `codePoints` that resolve into the set.
 */
export function subsetFont(
    font: TtfFont,
    codePoints: Iterable<number>,
    names: SubsetNames
): SubsetResult {
    const wanted = new Map<number, number>()
    for (const cp of codePoints) {
        const gid = font.cmap.get(cp)
        if (gid !== undefined && gid < font.numGlyphs) wanted.set(cp, gid)
    }

    const order = [...closeGlyphSet(font, wanted.values())].sort((a, b) => a - b)
    const glyphMap = new Map<number, number>()
    order.forEach((originalGid, newGid) => glyphMap.set(originalGid, newGid))

    const pairs: [number, number][] = []
    wanted.forEach((originalGid, cp) => {
        const mapped = glyphMap.get(originalGid)
        if (mapped !== undefined) pairs.push([cp, mapped])
    })

    const { glyf, loca, longLoca } = buildGlyfAndLoca(font, order, glyphMap)
    const tables: OutTable[] = [
        { tag: 'head', data: patchedHead(font, longLoca) },
        { tag: 'hhea', data: patchedHhea(font, order.length) },
        { tag: 'maxp', data: buildMaxp(font, order.length) },
        { tag: 'OS/2', data: patchedOs2(font, [...wanted.keys()]) },
        { tag: 'hmtx', data: buildHmtx(font, order) },
        { tag: 'cmap', data: buildCmap(pairs) },
        { tag: 'loca', data: loca },
        { tag: 'glyf', data: glyf },
        {
            tag: 'name',
            data: buildName(names.family, names.subfamily, font.postScriptName, font.legal)
        },
        { tag: 'post', data: buildPost(font) }
    ]
    COPIED_TABLES.forEach(name => {
        const data = font.tables[name]
        if (data && data.length) tables.push({ tag: name, data: data.slice() })
    })

    return { bytes: assemble(tables), glyphMap, order }
}

/**
 * Builds a font holding exactly the glyphs in `gids`, keyed by glyph id rather than
 * code point. Used for PDF embedding, where CIDs address glyphs directly.
 */
export function subsetByGlyphs(font: TtfFont, gids: Iterable<number>): SubsetResult {
    const order = [...closeGlyphSet(font, gids)].sort((a, b) => a - b)
    const glyphMap = new Map<number, number>()
    order.forEach((originalGid, newGid) => glyphMap.set(originalGid, newGid))

    const { glyf, loca, longLoca } = buildGlyfAndLoca(font, order, glyphMap)
    const tables: OutTable[] = [
        { tag: 'head', data: patchedHead(font, longLoca) },
        { tag: 'hhea', data: patchedHhea(font, order.length) },
        { tag: 'maxp', data: buildMaxp(font, order.length) },
        { tag: 'hmtx', data: buildHmtx(font, order) },
        { tag: 'loca', data: loca },
        { tag: 'glyf', data: glyf }
    ]
    COPIED_TABLES.forEach(name => {
        const data = font.tables[name]
        if (data && data.length) tables.push({ tag: name, data: data.slice() })
    })

    return { bytes: assemble(tables), glyphMap, order }
}

/** A deterministic six-letter tag, required on every subsetted PDF font name. */
export function subsetTag(seed: string): string {
    let hash = 0x811c9dc5
    for (let i = 0; i < seed.length; i++) {
        hash ^= seed.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193) >>> 0
    }
    let out = ''
    for (let i = 0; i < 6; i++) {
        out += String.fromCharCode(65 + (hash % 26))
        hash = Math.floor(hash / 26) + 7
    }
    return out
}
