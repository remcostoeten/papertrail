export type PdfName = { kind: 'name'; name: string }
export type PdfRef = { kind: 'ref'; num: number; gen: number }
export type PdfString = { kind: 'string'; bytes: Uint8Array }
export type PdfDict = Map<string, PdfValue>
export type PdfStream = { kind: 'stream'; dict: PdfDict; raw: Uint8Array }

export type PdfValue =
    | null
    | boolean
    | number
    | PdfName
    | PdfString
    | PdfRef
    | PdfStream
    | PdfValue[]
    | PdfDict

/** A bare keyword — `obj`, `endobj`, `R`, or a content-stream operator. */
export type PdfKeyword = { kind: 'keyword'; word: string }

const WHITESPACE = new Set([0, 9, 10, 12, 13, 32])
const DELIMITERS = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25])

function isWhite(byte: number): boolean {
    return WHITESPACE.has(byte)
}

function isRegular(byte: number): boolean {
    return !WHITESPACE.has(byte) && !DELIMITERS.has(byte)
}

export function isName(value: unknown, name?: string): value is PdfName {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
    if (!('kind' in value) || value.kind !== 'name') return false
    return name === undefined || (value as PdfName).name === name
}

export function isDict(value: unknown): value is PdfDict {
    return value instanceof Map
}

export function isRef(value: unknown): value is PdfRef {
    return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'ref'
}

export function isStream(value: unknown): value is PdfStream {
    return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'stream'
}

export function isString(value: unknown): value is PdfString {
    return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'string'
}

function isKeyword(value: unknown): value is PdfKeyword {
    return (
        typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'keyword'
    )
}

const HEX = '0123456789abcdefABCDEF'

function hexValue(byte: number): number {
    const at = HEX.indexOf(String.fromCharCode(byte))
    if (at < 0) return -1
    return at < 16 ? at : at - 6
}

/**
 * A cursor over PDF object syntax. The same grammar serves file bodies, object streams
 * and content streams, so the lexer is shared and only the caller decides what a bare
 * keyword means.
 */
export class Lexer {
    readonly bytes: Uint8Array
    at: number

    constructor(bytes: Uint8Array, at = 0) {
        this.bytes = bytes
        this.at = at
    }

    get done(): boolean {
        return this.at >= this.bytes.length
    }

    skipWhite(): void {
        while (this.at < this.bytes.length) {
            const byte = this.bytes[this.at] ?? 0
            if (isWhite(byte)) {
                this.at += 1
                continue
            }
            if (byte === 0x25) {
                while (this.at < this.bytes.length) {
                    const next = this.bytes[this.at] ?? 0
                    if (next === 10 || next === 13) break
                    this.at += 1
                }
                continue
            }
            return
        }
    }

    private readRegular(): string {
        const start = this.at
        while (this.at < this.bytes.length && isRegular(this.bytes[this.at] ?? 0)) this.at += 1
        let out = ''
        for (let i = start; i < this.at; i += 1) out += String.fromCharCode(this.bytes[i] ?? 0)
        return out
    }

    private readName(): PdfName {
        this.at += 1
        const raw = this.readRegular()
        let name = ''
        for (let i = 0; i < raw.length; i += 1) {
            if (raw[i] === '#' && i + 2 < raw.length) {
                const code = parseInt(raw.slice(i + 1, i + 3), 16)
                if (!Number.isNaN(code)) {
                    name += String.fromCharCode(code)
                    i += 2
                    continue
                }
            }
            name += raw[i]
        }
        return { kind: 'name', name }
    }

    private readLiteralString(): PdfString {
        this.at += 1
        const out: number[] = []
        let depth = 1
        while (this.at < this.bytes.length) {
            const byte = this.bytes[this.at] ?? 0
            this.at += 1
            if (byte === 0x5c) {
                const next = this.bytes[this.at] ?? 0
                this.at += 1
                if (next === 0x6e) out.push(10)
                else if (next === 0x72) out.push(13)
                else if (next === 0x74) out.push(9)
                else if (next === 0x62) out.push(8)
                else if (next === 0x66) out.push(12)
                else if (next === 10) continue
                else if (next === 13) {
                    if ((this.bytes[this.at] ?? 0) === 10) this.at += 1
                    continue
                } else if (next >= 0x30 && next <= 0x37) {
                    let code = next - 0x30
                    for (let i = 0; i < 2; i += 1) {
                        const digit = this.bytes[this.at] ?? 0
                        if (digit < 0x30 || digit > 0x37) break
                        code = code * 8 + (digit - 0x30)
                        this.at += 1
                    }
                    out.push(code & 0xff)
                } else out.push(next)
                continue
            }
            if (byte === 0x28) depth += 1
            if (byte === 0x29) {
                depth -= 1
                if (!depth) break
            }
            out.push(byte)
        }
        return { kind: 'string', bytes: new Uint8Array(out) }
    }

    private readHexString(): PdfString {
        this.at += 1
        const out: number[] = []
        let high = -1
        while (this.at < this.bytes.length) {
            const byte = this.bytes[this.at] ?? 0
            this.at += 1
            if (byte === 0x3e) break
            const value = hexValue(byte)
            if (value < 0) continue
            if (high < 0) high = value
            else {
                out.push(high * 16 + value)
                high = -1
            }
        }
        if (high >= 0) out.push(high * 16)
        return { kind: 'string', bytes: new Uint8Array(out) }
    }

    private readArray(): PdfValue[] {
        this.at += 1
        const out: PdfValue[] = []
        for (;;) {
            this.skipWhite()
            if (this.done) break
            if ((this.bytes[this.at] ?? 0) === 0x5d) {
                this.at += 1
                break
            }
            const value = this.nextObject()
            if (value === undefined || isKeyword(value)) continue
            out.push(value)
        }
        return out
    }

    private readDict(): PdfDict {
        this.at += 2
        const dict: PdfDict = new Map()
        for (;;) {
            this.skipWhite()
            if (this.done) break
            if ((this.bytes[this.at] ?? 0) === 0x3e) {
                this.at += 1
                if ((this.bytes[this.at] ?? 0) === 0x3e) this.at += 1
                break
            }
            if ((this.bytes[this.at] ?? 0) !== 0x2f) {
                const skipped = this.nextObject()
                if (skipped === undefined) break
                continue
            }
            const key = this.readName()
            const value = this.nextObject()
            if (value === undefined || isKeyword(value)) continue
            dict.set(key.name, value)
        }
        return dict
    }

    /**
     * The next token. Returns a keyword object for bare words, so callers can drive both
     * `N G R` references and content-stream operators off one loop; `undefined` at the end.
     */
    next(): PdfValue | PdfKeyword | undefined {
        this.skipWhite()
        if (this.done) return undefined
        const byte = this.bytes[this.at] ?? 0

        if (byte === 0x2f) return this.readName()
        if (byte === 0x28) return this.readLiteralString()
        if (byte === 0x5b) return this.readArray()
        if (byte === 0x3c) {
            return (this.bytes[this.at + 1] ?? 0) === 0x3c ? this.readDict() : this.readHexString()
        }
        if (byte === 0x5d || byte === 0x3e || byte === 0x7b || byte === 0x7d || byte === 0x29) {
            this.at += 1
            return { kind: 'keyword', word: String.fromCharCode(byte) }
        }

        const word = this.readRegular()
        if (!word) {
            this.at += 1
            return { kind: 'keyword', word: '' }
        }
        if (word === 'true') return true
        if (word === 'false') return false
        if (word === 'null') return null
        if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) return parseFloat(word)
        // A number the writer mangled — `--5`, `4.`, `.` — still has to advance the cursor.
        if (/^[+-.\d]/.test(word)) {
            const value = parseFloat(word.replace(/(?!^)[+-]/g, ''))
            return Number.isNaN(value) ? 0 : value
        }
        return { kind: 'keyword', word }
    }

    /**
     * The next object, folding `N G R` into a reference. Bare keywords other than `R` are
     * returned as-is; the file parser uses them to spot `stream` and `endobj`.
     */
    nextObject(): PdfValue | PdfKeyword | undefined {
        const first = this.next()
        if (typeof first !== 'number' || !Number.isInteger(first) || first < 0) return first

        const mark = this.at
        const second = this.next()
        if (typeof second === 'number' && Number.isInteger(second) && second >= 0) {
            const third = this.next()
            if (isKeyword(third) && third.word === 'R') {
                return { kind: 'ref', num: first, gen: second }
            }
        }
        this.at = mark
        return first
    }
}

export function dictGet(dict: PdfDict | null, key: string): PdfValue {
    return dict?.get(key) ?? null
}

/** The latin-1 text of a PDF string, for names and CMap operands. */
export function stringText(value: PdfString): string {
    let out = ''
    value.bytes.forEach(byte => {
        out += String.fromCharCode(byte)
    })
    return out
}
