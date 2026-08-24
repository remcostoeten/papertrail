import { newBuf, padTo4, putBytes, putU16, putU32, takeBytes } from './binary'

const WOFF_SIGNATURE = 0x774f4646
const HEADER_SIZE = 44
const ENTRY_SIZE = 20

function isWoff(bytes: Uint8Array): boolean {
    if (bytes.length < HEADER_SIZE) return false
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    return view.getUint32(0) === WOFF_SIGNATURE
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
    const stream = new DecompressionStream('deflate')
    const writer = stream.writable.getWriter()
    void writer.write(bytes as unknown as BufferSource)
    void writer.close()

    const chunks: Uint8Array[] = []
    const reader = stream.readable.getReader()
    for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) chunks.push(value)
    }

    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
    const out = new Uint8Array(total)
    let at = 0
    chunks.forEach(chunk => {
        out.set(chunk, at)
        at += chunk.length
    })
    return out
}

function tagOf(value: number): string {
    return (
        String.fromCharCode((value >>> 24) & 0xff) +
        String.fromCharCode((value >>> 16) & 0xff) +
        String.fromCharCode((value >>> 8) & 0xff) +
        String.fromCharCode(value & 0xff)
    )
}

/**
 * Unpacks a WOFF 1.0 container back into the sfnt it wraps. WOFF is the shipped format
 * because it halves the download; the PDF writer needs the sfnt underneath it.
 */
export async function woffToSfnt(bytes: Uint8Array): Promise<Uint8Array> {
    if (!isWoff(bytes)) return bytes

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const flavor = view.getUint32(4)
    const numTables = view.getUint16(12)

    type Entry = { tag: string; data: Uint8Array }
    const entries: Entry[] = []

    for (let i = 0; i < numTables; i++) {
        const at = HEADER_SIZE + i * ENTRY_SIZE
        const tag = tagOf(view.getUint32(at))
        const offset = view.getUint32(at + 4)
        const compLength = view.getUint32(at + 8)
        const origLength = view.getUint32(at + 12)
        const raw = bytes.subarray(offset, offset + compLength)
        entries.push({ tag, data: compLength < origLength ? await inflate(raw) : raw })
    }

    const entrySelector = Math.floor(Math.log2(numTables || 1))
    const searchRange = 16 * 2 ** entrySelector

    const buf = newBuf(bytes.length * 2)
    putU32(buf, flavor)
    putU16(buf, numTables)
    putU16(buf, searchRange)
    putU16(buf, entrySelector)
    putU16(buf, numTables * 16 - searchRange)

    const directoryAt = buf.length
    entries.forEach(() => {
        putU32(buf, 0)
        putU32(buf, 0)
        putU32(buf, 0)
        putU32(buf, 0)
    })

    const placement: { offset: number; length: number }[] = []
    entries.forEach(entry => {
        padTo4(buf)
        placement.push({ offset: buf.length, length: entry.data.length })
        putBytes(buf, entry.data)
    })

    const out = takeBytes(buf)
    const outView = new DataView(out.buffer, out.byteOffset, out.byteLength)
    entries.forEach((entry, i) => {
        const at = directoryAt + i * 16
        const spot = placement[i]
        if (!spot) return
        for (let n = 0; n < 4; n++) out[at + n] = entry.tag.charCodeAt(n)
        outView.setUint32(at + 4, view.getUint32(HEADER_SIZE + i * ENTRY_SIZE + 16))
        outView.setUint32(at + 8, spot.offset)
        outView.setUint32(at + 12, spot.length)
    })
    return out
}
