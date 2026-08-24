import { noop } from '@/shared/noop'
import { FALLBACK_FONT, readFont } from './font'
import { Lexer, isName, isRef, isStream, isString } from './objects'
import type { PdfDocument } from './document'
import type { PdfDict, PdfValue } from './objects'
import type { Glyph, PdfFont } from './font'

export type TextItem = {
    text: string
    /** Device-space start and end of the run, and its baseline. */
    x: number
    xEnd: number
    y: number
    size: number
    bold: boolean
    italic: boolean
}

export type Matrix = [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

function multiply(m: Matrix, n: Matrix): Matrix {
    return [
        m[0] * n[0] + m[1] * n[2],
        m[0] * n[1] + m[1] * n[3],
        m[2] * n[0] + m[3] * n[2],
        m[2] * n[1] + m[3] * n[3],
        m[4] * n[0] + m[5] * n[2] + n[4],
        m[4] * n[1] + m[5] * n[3] + n[5]
    ]
}

type State = {
    ctm: Matrix
    font: PdfFont | null
    size: number
    charSpace: number
    wordSpace: number
    scale: number
    leading: number
    rise: number
}

function cloneState(state: State): State {
    return { ...state, ctm: [...state.ctm] as Matrix }
}

function isKeyword(value: unknown): value is { kind: 'keyword'; word: string } {
    return (
        typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'keyword'
    )
}

/** `BI … ID <binary> EI` — the payload is not object syntax, so it is stepped over whole. */
function skipInlineImage(data: Uint8Array, from: number): number {
    const white = new Set([0, 9, 10, 12, 13, 32])
    for (let at = from; at + 1 < data.length; at += 1) {
        if ((data[at] ?? 0) !== 0x45 || (data[at + 1] ?? 0) !== 0x49) continue
        if (!white.has(data[at - 1] ?? 0)) continue
        if (at + 2 >= data.length || white.has(data[at + 2] ?? 0)) return at + 2
    }
    return data.length
}

const MAX_DEPTH = 8
const MAX_ITEMS = 60_000

/**
 * Runs a page's content stream far enough to know where every glyph landed. Only the text
 * operators are interpreted; painting, colour and clipping are read and dropped, and an
 * inline image is skipped whole because its binary payload is not object syntax.
 */
export class ContentReader {
    private readonly doc: PdfDocument
    private readonly fonts = new Map<number, PdfFont>()
    readonly items: TextItem[] = []
    /** Glyphs whose font said nothing about what they mean — a subset with no `/ToUnicode`. */
    opaqueGlyphs = 0

    constructor(doc: PdfDocument) {
        this.doc = doc
    }

    private async font(resources: PdfDict | null, name: string): Promise<PdfFont> {
        const table = this.doc.dict(resources?.get('Font') ?? null)
        const entry = table?.get(name) ?? null
        const key = isRef(entry) ? entry.num : -1
        const cached = key >= 0 ? this.fonts.get(key) : undefined
        if (cached) return cached

        const dict = this.doc.dict(entry)
        let font = FALLBACK_FONT
        if (dict) {
            try {
                font = await readFont(this.doc, dict)
            } catch {
                noop()
            }
        }
        if (key >= 0) this.fonts.set(key, font)
        return font
    }

    private trm(state: State, tm: Matrix): Matrix {
        const glyphSpace: Matrix = [state.size * state.scale, 0, 0, state.size, 0, state.rise]
        return multiply(glyphSpace, multiply(tm, state.ctm))
    }

    private show(state: State, tm: Matrix, glyphs: Glyph[]): Matrix {
        if (!glyphs.length) return tm
        const start = this.trm(state, tm)
        let current = tm
        let text = ''

        glyphs.forEach(glyph => {
            if (!glyph.text && !glyph.isSpace) this.opaqueGlyphs += 1
            text += glyph.isSpace && !glyph.text ? ' ' : glyph.text
            const advance =
                (glyph.width * state.size +
                    state.charSpace +
                    (glyph.isSpace ? state.wordSpace : 0)) *
                state.scale
            current = multiply([1, 0, 0, 1, advance, 0], current)
        })

        if (text.trim() && this.items.length < MAX_ITEMS) {
            this.items.push({
                text,
                x: start[4],
                xEnd: this.trm(state, current)[4],
                y: start[5],
                size: Math.hypot(start[2], start[3]) || state.size,
                bold: state.font?.bold ?? false,
                italic: state.font?.italic ?? false
            })
        }
        return current
    }

    async run(data: Uint8Array, resources: PdfDict | null, ctm: Matrix, depth = 0): Promise<void> {
        if (depth > MAX_DEPTH) return

        const lexer = new Lexer(data, 0)
        const stack: PdfValue[] = []
        const states: State[] = []
        let state: State = {
            ctm,
            font: null,
            size: 0,
            charSpace: 0,
            wordSpace: 0,
            scale: 1,
            leading: 0,
            rise: 0
        }
        let tm: Matrix = IDENTITY
        let tlm: Matrix = IDENTITY

        function num(back: number): number {
            const value = stack[stack.length - back]
            return typeof value === 'number' ? value : 0
        }

        function nextLine(by: number): void {
            tlm = multiply([1, 0, 0, 1, 0, by], tlm)
            tm = [...tlm] as Matrix
        }

        for (;;) {
            const token = lexer.nextObject()
            if (token === undefined) break
            if (!isKeyword(token)) {
                stack.push(token)
                if (stack.length > 128) stack.shift()
                continue
            }

            const op = token.word
            switch (op) {
                case 'q':
                    states.push(cloneState(state))
                    break
                case 'Q': {
                    const restored = states.pop()
                    if (restored) state = restored
                    break
                }
                case 'cm':
                    state.ctm = multiply(
                        [num(6), num(5), num(4), num(3), num(2), num(1)],
                        state.ctm
                    )
                    break
                case 'BT':
                    tm = IDENTITY
                    tlm = IDENTITY
                    break
                case 'Tf': {
                    state.size = num(1)
                    const name = stack[stack.length - 2] ?? null
                    state.font = isName(name)
                        ? await this.font(resources, name.name)
                        : FALLBACK_FONT
                    break
                }
                case 'Tc':
                    state.charSpace = num(1)
                    break
                case 'Tw':
                    state.wordSpace = num(1)
                    break
                case 'Tz':
                    state.scale = num(1) / 100 || 1
                    break
                case 'TL':
                    state.leading = num(1)
                    break
                case 'Ts':
                    state.rise = num(1)
                    break
                case 'Td':
                    tlm = multiply([1, 0, 0, 1, num(2), num(1)], tlm)
                    tm = [...tlm] as Matrix
                    break
                case 'TD':
                    state.leading = -num(1)
                    tlm = multiply([1, 0, 0, 1, num(2), num(1)], tlm)
                    tm = [...tlm] as Matrix
                    break
                case 'Tm':
                    tlm = [num(6), num(5), num(4), num(3), num(2), num(1)]
                    tm = [...tlm] as Matrix
                    break
                case 'T*':
                    nextLine(-state.leading)
                    break
                case 'Tj':
                case "'":
                case '"': {
                    if (op === '"') {
                        state.wordSpace = num(3)
                        state.charSpace = num(2)
                    }
                    if (op !== 'Tj') nextLine(-state.leading)
                    const value = stack[stack.length - 1] ?? null
                    if (isString(value))
                        tm = this.show(state, tm, (state.font ?? FALLBACK_FONT).decode(value.bytes))
                    break
                }
                case 'TJ': {
                    const value = stack[stack.length - 1] ?? null
                    const font = state.font ?? FALLBACK_FONT
                    if (Array.isArray(value)) {
                        value.forEach(part => {
                            if (isString(part)) {
                                tm = this.show(state, tm, font.decode(part.bytes))
                                return
                            }
                            if (typeof part === 'number') {
                                tm = multiply(
                                    [1, 0, 0, 1, (-part / 1000) * state.size * state.scale, 0],
                                    tm
                                )
                            }
                        })
                    }
                    break
                }
                case 'Do': {
                    const name = stack[stack.length - 1] ?? null
                    if (isName(name)) await this.form(resources, name.name, state.ctm, depth)
                    break
                }
                case 'BI':
                    lexer.at = skipInlineImage(data, lexer.at)
                    break
                default:
                    break
            }
            if (op) stack.length = 0
        }
    }

    private async form(
        resources: PdfDict | null,
        name: string,
        ctm: Matrix,
        depth: number
    ): Promise<void> {
        const table = this.doc.dict(resources?.get('XObject') ?? null)
        const xobject = this.doc.resolve(table?.get(name) ?? null)
        if (!isStream(xobject)) return
        if (!isName(this.doc.resolve(xobject.dict.get('Subtype') ?? null), 'Form')) return

        const raw = this.doc.resolve(xobject.dict.get('Matrix') ?? null)
        const values = Array.isArray(raw) ? raw.map(entry => this.doc.number(entry, 0)) : []
        const local: Matrix =
            values.length >= 6
                ? [
                      values[0] ?? 1,
                      values[1] ?? 0,
                      values[2] ?? 0,
                      values[3] ?? 1,
                      values[4] ?? 0,
                      values[5] ?? 0
                  ]
                : IDENTITY
        const own = this.doc.dict(xobject.dict.get('Resources') ?? null)

        try {
            const data = await this.doc.streamData(xobject)
            await this.run(data, own ?? resources, multiply(local, ctm), depth + 1)
        } catch {
            noop()
        }
    }
}

export { IDENTITY }
