import { baseEncoding, glyphText } from './encoding'
import { Lexer, isDict, isName, isStream, isString } from './objects'
import type { PdfDocument } from './document'
import type { PdfDict, PdfValue } from './objects'

export type Glyph = {
    code: number
    text: string
    /** Advance in text-space units per 1 unit of font size. */
    width: number
    /** Word spacing only applies to a single-byte code 32. */
    isSpace: boolean
}

export type PdfFont = {
    bold: boolean
    italic: boolean
    /** True when nothing in the font could say what its codes mean. */
    opaque: boolean
    decode: (bytes: Uint8Array) => Glyph[]
}

/** A `<0041>`-style CMap operand read as UTF-16BE text. */
function bfText(value: PdfValue): string {
    if (!isString(value)) return ''
    const bytes = value.bytes
    if (bytes.length === 1) return String.fromCharCode(bytes[0] ?? 0)
    let out = ''
    for (let i = 0; i + 1 < bytes.length; i += 2) {
        out += String.fromCharCode(((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0))
    }
    return out
}

function codeOf(value: PdfValue): number {
    if (!isString(value)) return -1
    let code = 0
    value.bytes.forEach(byte => {
        code = (code << 8) | byte
    })
    return code
}

/**
 * Reads a `/ToUnicode` CMap into code → text. Only `bfchar` and `bfrange` matter: the
 * codespace is already fixed by whether the font is simple or composite.
 */
function parseToUnicode(data: Uint8Array): Map<number, string> {
    const map = new Map<number, string>()
    const lexer = new Lexer(data, 0)
    let pending: PdfValue[] = []

    for (;;) {
        const token = lexer.nextObject()
        if (token === undefined) break
        if (
            typeof token === 'object' &&
            token !== null &&
            'kind' in token &&
            token.kind === 'keyword'
        ) {
            if (token.word === 'endbfchar') {
                for (let i = 0; i + 1 < pending.length; i += 2) {
                    const code = codeOf(pending[i] ?? null)
                    if (code >= 0) map.set(code, bfText(pending[i + 1] ?? null))
                }
            }
            if (token.word === 'endbfrange') {
                for (let i = 0; i + 2 < pending.length; i += 3) {
                    const from = codeOf(pending[i] ?? null)
                    const to = codeOf(pending[i + 1] ?? null)
                    const target = pending[i + 2] ?? null
                    if (from < 0 || to < from || to - from > 0xffff) continue
                    if (Array.isArray(target)) {
                        for (let step = 0; step <= to - from; step += 1) {
                            map.set(from + step, bfText(target[step] ?? null))
                        }
                        continue
                    }
                    const start = bfText(target)
                    if (!start) continue
                    const head = start.slice(0, -1)
                    const tail = start.charCodeAt(start.length - 1)
                    for (let step = 0; step <= to - from; step += 1) {
                        map.set(from + step, head + String.fromCharCode(tail + step))
                    }
                }
            }
            pending = []
            continue
        }
        pending.push(token)
        if (pending.length > 3000) pending = pending.slice(-3)
    }
    return map
}

function simpleEncoding(doc: PdfDocument, dict: PdfDict, symbolic: boolean): string[] {
    const value = doc.resolve(dict.get('Encoding') ?? null)
    const table =
        (symbolic ? baseEncoding('StandardEncoding') : baseEncoding('WinAnsiEncoding'))?.slice() ??
        []

    if (isName(value)) return baseEncoding(value.name)?.slice() ?? table
    if (!isDict(value)) return table

    const base = doc.resolve(value.get('BaseEncoding') ?? null)
    const out = (isName(base) ? baseEncoding(base.name) : null)?.slice() ?? table

    const differences = doc.resolve(value.get('Differences') ?? null)
    if (Array.isArray(differences)) {
        let code = 0
        differences.forEach(item => {
            const entry = doc.resolve(item)
            if (typeof entry === 'number') {
                code = entry
                return
            }
            if (isName(entry) && code >= 0 && code < 256) {
                out[code] = glyphText(entry.name)
                code += 1
            }
        })
    }
    return out
}

function simpleWidths(doc: PdfDocument, dict: PdfDict, descriptor: PdfDict | null): number[] {
    const missing = doc.number(descriptor?.get('MissingWidth') ?? null, 0)
    const widths = new Array<number>(256).fill(missing)
    const first = doc.number(dict.get('FirstChar') ?? null, 0)
    const list = doc.resolve(dict.get('Widths') ?? null)

    if (!Array.isArray(list) || !list.length) {
        // No metrics at all: a rough monospace-ish guess is enough for gap detection, which is
        // the only thing widths are used for here.
        for (let code = 0; code < 256; code += 1) widths[code] = code === 32 ? 250 : 500
        return widths
    }

    list.forEach((entry, i) => {
        const code = first + i
        if (code < 0 || code > 255) return
        widths[code] = doc.number(entry, missing)
    })
    return widths
}

/** The `/W` array of a CID font: `c [w …]` runs and `first last w` spans. */
function cidWidths(doc: PdfDocument, descendant: PdfDict | null): Map<number, number> {
    const widths = new Map<number, number>()
    const list = doc.resolve(descendant?.get('W') ?? null)
    if (!Array.isArray(list)) return widths

    let at = 0
    while (at < list.length) {
        const first = doc.number(list[at] ?? null, NaN)
        const second = doc.resolve(list[at + 1] ?? null)
        if (Number.isNaN(first)) break
        if (Array.isArray(second)) {
            second.forEach((entry, i) => widths.set(first + i, doc.number(entry, 0)))
            at += 2
            continue
        }
        const last = doc.number(list[at + 1] ?? null, NaN)
        const width = doc.number(list[at + 2] ?? null, NaN)
        if (Number.isNaN(last) || Number.isNaN(width)) break
        if (last >= first && last - first < 65536) {
            for (let cid = first; cid <= last; cid += 1) widths.set(cid, width)
        }
        at += 3
    }
    return widths
}

function styleOf(doc: PdfDocument, name: string, descriptor: PdfDict | null): [boolean, boolean] {
    const flags = doc.number(descriptor?.get('Flags') ?? null, 0)
    const weight = doc.number(descriptor?.get('FontWeight') ?? null, 0)
    const stem = doc.number(descriptor?.get('StemV') ?? null, 0)
    const bold =
        /bold|black|heavy|semibold|demi/i.test(name) ||
        weight >= 600 ||
        stem > 120 ||
        (flags & 0x40000) !== 0
    const italic = /italic|oblique/i.test(name) || (flags & 0x40) !== 0
    return [bold, italic]
}

async function toUnicodeMap(doc: PdfDocument, dict: PdfDict): Promise<Map<number, string> | null> {
    const stream = doc.resolve(dict.get('ToUnicode') ?? null)
    if (!isStream(stream)) return null
    try {
        return parseToUnicode(await doc.streamData(stream))
    } catch {
        return null
    }
}

async function compositeFont(doc: PdfDocument, dict: PdfDict, name: string): Promise<PdfFont> {
    const descendants = doc.resolve(dict.get('DescendantFonts') ?? null)
    const descendant = doc.dict(Array.isArray(descendants) ? (descendants[0] ?? null) : null)
    const descriptor = doc.dict(descendant?.get('FontDescriptor') ?? null)
    const [bold, italic] = styleOf(doc, name, descriptor)

    const unicode = await toUnicodeMap(doc, dict)
    const widths = cidWidths(doc, descendant)
    const fallback = doc.number(descendant?.get('DW') ?? null, 1000)

    return {
        bold,
        italic,
        opaque: !unicode,
        decode: bytes => {
            const glyphs: Glyph[] = []
            for (let i = 0; i + 1 < bytes.length; i += 2) {
                const code = ((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0)
                glyphs.push({
                    code,
                    text: unicode?.get(code) ?? '',
                    width: (widths.get(code) ?? fallback) / 1000,
                    isSpace: false
                })
            }
            return glyphs
        }
    }
}

async function simpleFont(doc: PdfDocument, dict: PdfDict, name: string): Promise<PdfFont> {
    const descriptor = doc.dict(dict.get('FontDescriptor') ?? null)
    const [bold, italic] = styleOf(doc, name, descriptor)
    const symbolic = (doc.number(descriptor?.get('Flags') ?? null, 0) & 4) !== 0

    const unicode = await toUnicodeMap(doc, dict)
    const encoding = simpleEncoding(doc, dict, symbolic && !dict.has('Encoding'))
    const widths = simpleWidths(doc, dict, descriptor)

    const scale = (() => {
        const matrix = doc.resolve(dict.get('FontMatrix') ?? null)
        if (!Array.isArray(matrix)) return 0.001
        const first = doc.number(matrix[0] ?? null, 0.001)
        return first || 0.001
    })()

    return {
        bold,
        italic,
        opaque: !unicode && encoding.every(entry => !entry),
        decode: bytes =>
            Array.from(bytes, code => ({
                code,
                text: unicode?.get(code) ?? encoding[code] ?? '',
                width: (widths[code] ?? 0) * scale,
                isSpace: code === 32
            }))
    }
}

export async function readFont(doc: PdfDocument, dict: PdfDict): Promise<PdfFont> {
    const base = doc.resolve(dict.get('BaseFont') ?? null)
    const name = isName(base) ? base.name : ''
    const subtype = doc.resolve(dict.get('Subtype') ?? null)
    if (isName(subtype, 'Type0')) return compositeFont(doc, dict, name)
    return simpleFont(doc, dict, name)
}

/** Used when a resource is missing entirely, so a page still yields its text. */
export const FALLBACK_FONT: PdfFont = {
    bold: false,
    italic: false,
    opaque: false,
    decode: bytes =>
        Array.from(bytes, code => ({
            code,
            text: baseEncoding('WinAnsiEncoding')?.[code] ?? '',
            width: code === 32 ? 0.25 : 0.5,
            isSpace: code === 32
        }))
}
