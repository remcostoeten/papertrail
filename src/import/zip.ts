const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50
const EOCD_MIN_SIZE = 22
const MAX_COMMENT_SIZE = 0xffff
const METHOD_STORED = 0
const METHOD_DEFLATE = 8

/** The decoded contents of an archive, keyed by entry name. */
export type ZipEntries = Map<string, Uint8Array>

type CentralEntry = {
    name: string
    method: number
    compressedSize: number
    uncompressedSize: number
    localOffset: number
}

function findEocd(view: DataView): number {
    const scanLimit = Math.min(view.byteLength, MAX_COMMENT_SIZE + EOCD_MIN_SIZE)
    const lowest = view.byteLength - scanLimit
    for (let at = view.byteLength - EOCD_MIN_SIZE; at >= lowest; at -= 1) {
        if (view.getUint32(at, true) === EOCD_SIGNATURE) return at
    }
    throw new Error('This file is not a zip archive.')
}

function decodeName(bytes: Uint8Array): string {
    return new TextDecoder('utf-8').decode(bytes)
}

function readCentralDirectory(
    view: DataView,
    bytes: Uint8Array,
    start: number,
    count: number
): CentralEntry[] {
    const entries: CentralEntry[] = []
    let at = start
    for (let index = 0; index < count; index += 1) {
        if (at + 46 > view.byteLength) {
            throw new Error(
                'This zip archive is truncated: its directory runs past the end of the file.'
            )
        }
        if (view.getUint32(at, true) !== CENTRAL_SIGNATURE) {
            throw new Error('This zip archive is damaged: its directory entries are unreadable.')
        }
        const method = view.getUint16(at + 10, true)
        const compressedSize = view.getUint32(at + 20, true)
        const uncompressedSize = view.getUint32(at + 24, true)
        const nameLength = view.getUint16(at + 28, true)
        const extraLength = view.getUint16(at + 30, true)
        const commentLength = view.getUint16(at + 32, true)
        const localOffset = view.getUint32(at + 42, true)
        const nameStart = at + 46
        if (nameStart + nameLength > view.byteLength) {
            throw new Error(
                'This zip archive is truncated: an entry name runs past the end of the file.'
            )
        }
        entries.push({
            name: decodeName(bytes.subarray(nameStart, nameStart + nameLength)),
            method,
            compressedSize,
            uncompressedSize,
            localOffset
        })
        at = nameStart + nameLength + extraLength + commentLength
    }
    return entries
}

function localDataStart(view: DataView, entry: CentralEntry): number {
    const at = entry.localOffset
    if (at + 30 > view.byteLength || view.getUint32(at, true) !== LOCAL_SIGNATURE) {
        throw new Error(
            `This zip archive is damaged: the entry "${entry.name}" has no local header.`
        )
    }
    // The local extra field is padded independently of the central one, so its length has to
    // be read here; reusing the central directory's value lands mid-file for many writers.
    const nameLength = view.getUint16(at + 26, true)
    const extraLength = view.getUint16(at + 28, true)
    return at + 30 + nameLength + extraLength
}

/**
 * Feeds the decompressor directly rather than through `Blob`/`Response`, so the only
 * platform object involved is the stream itself. Mixing implementations — a document's
 * `Blob` with the host's `DecompressionStream` — fails in mixed-realm environments.
 */
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
    const stream = new DecompressionStream('deflate-raw')
    const writer = stream.writable.getWriter()
    const pending = writer.write(new Uint8Array(data)).then(() => writer.close())
    const reader = stream.readable.getReader()

    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        total += value.byteLength
    }
    await pending

    const out = new Uint8Array(total)
    let at = 0
    chunks.forEach(chunk => {
        out.set(chunk, at)
        at += chunk.byteLength
    })
    return out
}

async function readEntry(
    view: DataView,
    bytes: Uint8Array,
    entry: CentralEntry
): Promise<Uint8Array> {
    const start = localDataStart(view, entry)
    if (entry.method === METHOD_STORED) {
        const end = start + entry.uncompressedSize
        if (end > bytes.byteLength) {
            throw new Error(
                `This zip archive is truncated: the entry "${entry.name}" is incomplete.`
            )
        }
        return bytes.slice(start, end)
    }
    if (entry.method !== METHOD_DEFLATE) {
        throw new Error(
            `The entry "${entry.name}" uses an unsupported compression method (${String(entry.method)}).`
        )
    }
    const end = start + entry.compressedSize
    if (end > bytes.byteLength) {
        throw new Error(`This zip archive is truncated: the entry "${entry.name}" is incomplete.`)
    }
    try {
        return await inflateRaw(bytes.subarray(start, end))
    } catch {
        throw new Error(`The entry "${entry.name}" could not be decompressed.`)
    }
}

/**
 * Read every file in a zip archive into memory.
 *
 * Supports stored and deflated entries; directory entries are skipped. Zip64 and
 * encrypted archives are not supported and throw.
 */
export async function readZip(buffer: ArrayBuffer): Promise<ZipEntries> {
    const bytes = new Uint8Array(buffer)
    if (bytes.byteLength < EOCD_MIN_SIZE) throw new Error('This file is not a zip archive.')
    const view = new DataView(buffer)
    const eocd = findEocd(view)
    const count = view.getUint16(eocd + 10, true)
    const directoryOffset = view.getUint32(eocd + 16, true)
    if (directoryOffset >= view.byteLength) {
        throw new Error('This zip archive is damaged: its directory offset is out of range.')
    }
    const entries: ZipEntries = new Map()
    for (const entry of readCentralDirectory(view, bytes, directoryOffset, count)) {
        if (entry.name.endsWith('/')) continue
        entries.set(entry.name, await readEntry(view, bytes, entry))
    }
    return entries
}

/** The UTF-8 text of one entry, or null when the archive has no such name. */
export function entryText(entries: ZipEntries, name: string): string | null {
    const bytes = entries.get(name)
    if (!bytes) return null
    return new TextDecoder('utf-8').decode(bytes)
}
