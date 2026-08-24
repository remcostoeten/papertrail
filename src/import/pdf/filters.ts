import { noop } from '@/shared/noop'
import { isDict, isName } from './objects'
import type { PdfDict, PdfValue } from './objects'

/**
 * Feeds the decompressor and keeps whatever came out even when it fails: a truncated or
 * slightly damaged content stream still holds readable text up to the bad block, and
 * throwing that away would lose the whole page.
 */
async function pump(format: 'deflate' | 'deflate-raw', data: Uint8Array): Promise<Uint8Array> {
    const stream = new DecompressionStream(format)
    const writer = stream.writable.getWriter()
    const pending = writer.write(new Uint8Array(data)).then(
        () => writer.close(),
        () => noop()
    )
    const reader = stream.readable.getReader()

    const chunks: Uint8Array[] = []
    let total = 0
    try {
        for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            chunks.push(value)
            total += value.byteLength
        }
    } catch {
        noop()
    }
    await pending.catch(noop)

    const out = new Uint8Array(total)
    let at = 0
    chunks.forEach(chunk => {
        out.set(chunk, at)
        at += chunk.byteLength
    })
    return out
}

/** Writers disagree about whether a `FlateDecode` stream carries a zlib header. */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
    const first = data[0] ?? 0
    const zlib = (first & 0x0f) === 8 && ((first << 8) + (data[1] ?? 0)) % 31 === 0
    const order = zlib
        ? (['deflate', 'deflate-raw'] as const)
        : (['deflate-raw', 'deflate'] as const)

    const primary = await pump(order[0], data)
    if (primary.length) return primary
    return pump(order[1], data)
}

function asciiHexDecode(data: Uint8Array): Uint8Array {
    const out: number[] = []
    let high = -1
    for (const byte of data) {
        if (byte === 0x3e) break
        const digit = parseInt(String.fromCharCode(byte), 16)
        if (Number.isNaN(digit)) continue
        if (high < 0) high = digit
        else {
            out.push(high * 16 + digit)
            high = -1
        }
    }
    if (high >= 0) out.push(high * 16)
    return new Uint8Array(out)
}

function ascii85Decode(data: Uint8Array): Uint8Array {
    const out: number[] = []
    const group: number[] = []
    let at = 0
    if (data[0] === 0x3c && data[1] === 0x7e) at = 2

    function flush(count: number): void {
        while (group.length < 5) group.push(84)
        let value = 0
        for (let i = 0; i < 5; i += 1) value = value * 85 + (group[i] ?? 0)
        const bytes = [
            (value >>> 24) & 0xff,
            (value >>> 16) & 0xff,
            (value >>> 8) & 0xff,
            value & 0xff
        ]
        for (let i = 0; i < count; i += 1) out.push(bytes[i] ?? 0)
        group.length = 0
    }

    for (; at < data.length; at += 1) {
        const byte = data[at] ?? 0
        if (byte === 0x7e) break
        if (byte === 0x7a && !group.length) {
            out.push(0, 0, 0, 0)
            continue
        }
        if (byte < 0x21 || byte > 0x75) continue
        group.push(byte - 0x21)
        if (group.length === 5) flush(4)
    }
    if (group.length > 1) flush(group.length - 1)
    return new Uint8Array(out)
}

function runLengthDecode(data: Uint8Array): Uint8Array {
    const out: number[] = []
    let at = 0
    while (at < data.length) {
        const length = data[at] ?? 128
        at += 1
        if (length === 128) break
        if (length < 128) {
            for (let i = 0; i <= length; i += 1) out.push(data[at + i] ?? 0)
            at += length + 1
            continue
        }
        const byte = data[at] ?? 0
        at += 1
        for (let i = 0; i < 257 - length; i += 1) out.push(byte)
    }
    return new Uint8Array(out)
}

function lzwDecode(data: Uint8Array, early: number): Uint8Array {
    const out: number[] = []
    let table: number[][] = []
    let width = 9
    let previous: number[] | null = null
    let bitBuffer = 0
    let bitCount = 0

    function reset(): void {
        table = Array.from({ length: 256 }, (_unused, i) => [i])
        table.push([], [])
        width = 9
        previous = null
    }
    reset()

    for (const byte of data) {
        bitBuffer = (bitBuffer << 8) | byte
        bitCount += 8
        while (bitCount >= width) {
            const code = (bitBuffer >> (bitCount - width)) & ((1 << width) - 1)
            bitCount -= width
            if (code === 256) {
                reset()
                continue
            }
            if (code === 257) return new Uint8Array(out)

            let entry: number[]
            if (code < table.length && table[code]?.length) entry = table[code] ?? []
            else if (previous) entry = [...previous, previous[0] ?? 0]
            else continue

            out.push(...entry)
            if (previous) table.push([...previous, entry[0] ?? 0])
            previous = entry
            if (table.length + early >= 1 << width && width < 12) width += 1
        }
    }
    return new Uint8Array(out)
}

/** Undoes the PNG or TIFF predictor a writer applied before compressing. */
function unpredict(
    data: Uint8Array,
    predictor: number,
    colors: number,
    bpc: number,
    columns: number
): Uint8Array {
    if (predictor < 2) return data
    const bpp = Math.max(1, Math.ceil((colors * bpc) / 8))
    const rowLength = Math.ceil((colors * bpc * columns) / 8)

    if (predictor === 2) {
        if (bpc !== 8) return data
        for (let row = 0; row + rowLength <= data.length; row += rowLength) {
            for (let i = bpp; i < rowLength; i += 1) {
                const at = row + i
                data[at] = ((data[at] ?? 0) + (data[at - bpp] ?? 0)) & 0xff
            }
        }
        return data
    }

    const rows = Math.floor(data.length / (rowLength + 1))
    const out = new Uint8Array(rows * rowLength)
    let previous = new Uint8Array(rowLength)

    for (let row = 0; row < rows; row += 1) {
        const tag = data[row * (rowLength + 1)] ?? 0
        const source = data.subarray(row * (rowLength + 1) + 1, (row + 1) * (rowLength + 1))
        const current = new Uint8Array(rowLength)
        for (let i = 0; i < rowLength; i += 1) {
            const raw = source[i] ?? 0
            const left = i >= bpp ? (current[i - bpp] ?? 0) : 0
            const up = previous[i] ?? 0
            const upLeft = i >= bpp ? (previous[i - bpp] ?? 0) : 0
            let value = raw
            if (tag === 1) value = raw + left
            else if (tag === 2) value = raw + up
            else if (tag === 3) value = raw + ((left + up) >> 1)
            else if (tag === 4) {
                const guess = left + up - upLeft
                const dLeft = Math.abs(guess - left)
                const dUp = Math.abs(guess - up)
                const dUpLeft = Math.abs(guess - upLeft)
                if (dLeft <= dUp && dLeft <= dUpLeft) value = raw + left
                else if (dUp <= dUpLeft) value = raw + up
                else value = raw + upLeft
            }
            current[i] = value & 0xff
        }
        out.set(current, row * rowLength)
        previous = current
    }
    return out
}

type Resolve = (value: PdfValue) => PdfValue

function asList(value: PdfValue): PdfValue[] {
    if (value === null) return []
    return Array.isArray(value) ? value : [value]
}

function numberAt(dict: PdfDict | null, key: string, fallback: number, resolve: Resolve): number {
    const value = resolve(dict?.get(key) ?? null)
    return typeof value === 'number' ? value : fallback
}

/** The decoded bytes of a stream, running its `/Filter` chain in order. */
export async function decodeStream(
    dict: PdfDict,
    raw: Uint8Array,
    resolve: Resolve
): Promise<Uint8Array> {
    const filters = asList(resolve(dict.get('Filter') ?? dict.get('F') ?? null)).map(resolve)
    const parms = asList(resolve(dict.get('DecodeParms') ?? dict.get('DP') ?? null)).map(resolve)

    let data = raw
    for (let i = 0; i < filters.length; i += 1) {
        const filter = filters[i] ?? null
        if (!isName(filter)) continue
        const parm = parms[i] ?? null
        const options = isDict(parm) ? parm : null

        if (filter.name === 'FlateDecode' || filter.name === 'Fl') data = await inflate(data)
        else if (filter.name === 'LZWDecode' || filter.name === 'LZW') {
            data = lzwDecode(data, numberAt(options, 'EarlyChange', 1, resolve))
        } else if (filter.name === 'ASCIIHexDecode' || filter.name === 'AHx')
            data = asciiHexDecode(data)
        else if (filter.name === 'ASCII85Decode' || filter.name === 'A85')
            data = ascii85Decode(data)
        else if (filter.name === 'RunLengthDecode' || filter.name === 'RL')
            data = runLengthDecode(data)
        else return data

        if (!options) continue
        data = unpredict(
            data,
            numberAt(options, 'Predictor', 1, resolve),
            numberAt(options, 'Colors', 1, resolve),
            numberAt(options, 'BitsPerComponent', 8, resolve),
            numberAt(options, 'Columns', 1, resolve)
        )
    }
    return data
}
