const LOCAL_SIGNATURE = 0x04034b50
const CENTRAL_SIGNATURE = 0x02014b50
const EOCD_SIGNATURE = 0x06054b50
const VERSION = 20
const METHOD_STORED = 0

/** A file to place in the archive; strings are written as UTF-8. */
export type ZipFile = {
    name: string
    data: Uint8Array | string
}

const CRC_TABLE = (() => {
    const table = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
        let c = n
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        table[n] = c >>> 0
    }
    return table
})()

export function crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff
    for (let i = 0; i < bytes.length; i++) {
        const byte = bytes[i] ?? 0
        crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
    }
    return (crc ^ 0xffffffff) >>> 0
}

function encode(data: Uint8Array | string): Uint8Array {
    return typeof data === 'string' ? new TextEncoder().encode(data) : data
}

/** MS-DOS date/time fields, pinned so the same input always yields the same bytes. */
const DOS_TIME = 0
const DOS_DATE = (1 << 5) | 1

type Prepared = {
    name: Uint8Array
    data: Uint8Array
    crc: number
    offset: number
}

/**
 * Writes a zip archive with every entry stored uncompressed — the Office container
 * format accepts that, and the document parts are small enough that inflating them in
 * Word costs nothing. Deterministic: the same files produce byte-identical output.
 */
export function writeZip(files: ZipFile[]): Uint8Array<ArrayBuffer> {
    const entries: Prepared[] = []
    let offset = 0
    files.forEach(file => {
        const name = new TextEncoder().encode(file.name)
        const data = encode(file.data)
        entries.push({ name, data, crc: crc32(data), offset })
        offset += 30 + name.length + data.length
    })

    const centralSize = entries.reduce((sum, entry) => sum + 46 + entry.name.length, 0)
    const out = new Uint8Array(offset + centralSize + 22)
    const view = new DataView(out.buffer)
    let at = 0

    function u16(value: number): void {
        view.setUint16(at, value, true)
        at += 2
    }

    function u32(value: number): void {
        view.setUint32(at, value >>> 0, true)
        at += 4
    }

    function bytes(value: Uint8Array): void {
        out.set(value, at)
        at += value.length
    }

    entries.forEach(entry => {
        u32(LOCAL_SIGNATURE)
        u16(VERSION)
        u16(0)
        u16(METHOD_STORED)
        u16(DOS_TIME)
        u16(DOS_DATE)
        u32(entry.crc)
        u32(entry.data.length)
        u32(entry.data.length)
        u16(entry.name.length)
        u16(0)
        bytes(entry.name)
        bytes(entry.data)
    })

    const centralStart = at
    entries.forEach(entry => {
        u32(CENTRAL_SIGNATURE)
        u16(VERSION)
        u16(VERSION)
        u16(0)
        u16(METHOD_STORED)
        u16(DOS_TIME)
        u16(DOS_DATE)
        u32(entry.crc)
        u32(entry.data.length)
        u32(entry.data.length)
        u16(entry.name.length)
        u16(0)
        u16(0)
        u16(0)
        u16(0)
        u32(0)
        u32(entry.offset)
        bytes(entry.name)
    })

    const centralEnd = at
    u32(EOCD_SIGNATURE)
    u16(0)
    u16(0)
    u16(entries.length)
    u16(entries.length)
    u32(centralEnd - centralStart)
    u32(centralStart)
    u16(0)
    return out
}
