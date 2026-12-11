import { describe, expect, it } from 'vite-plus/test'
import { entryText, readZip } from '@/import/zip'

type BuildEntry = {
    name: string
    text?: string
    bytes?: Uint8Array
    stored?: boolean
    localExtra?: number
    centralExtra?: number
}

const CRC_TABLE = buildCrcTable()

function buildCrcTable(): Uint32Array {
    const table = new Uint32Array(256)
    for (let index = 0; index < 256; index += 1) {
        let value = index
        for (let bit = 0; bit < 8; bit += 1) {
            value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
        }
        table[index] = value >>> 0
    }
    return table
}

function crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff
    for (const byte of bytes) {
        crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8)
    }
    return (crc ^ 0xffffffff) >>> 0
}

function encode(text: string): Uint8Array {
    return new TextEncoder().encode(text)
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
    const stream = new Blob([data as BlobPart])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
}

function concat(chunks: Uint8Array[]): Uint8Array {
    const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
    const out = new Uint8Array(total)
    let at = 0
    for (const chunk of chunks) {
        out.set(chunk, at)
        at += chunk.byteLength
    }
    return out
}

async function buildZip(entries: BuildEntry[], comment = ''): Promise<ArrayBuffer> {
    const locals: Uint8Array[] = []
    const centrals: Uint8Array[] = []
    let offset = 0

    for (const entry of entries) {
        const raw = entry.bytes ?? encode(entry.text ?? '')
        const stored = entry.stored === true
        const payload = stored ? raw : await deflateRaw(raw)
        const name = encode(entry.name)
        const localExtra = new Uint8Array(entry.localExtra ?? 0)
        const centralExtra = new Uint8Array(entry.centralExtra ?? 0)
        const method = stored ? 0 : 8
        const crc = crc32(raw)

        const local = new Uint8Array(30 + name.byteLength + localExtra.byteLength)
        const localView = new DataView(local.buffer)
        localView.setUint32(0, 0x04034b50, true)
        localView.setUint16(4, 20, true)
        localView.setUint16(8, method, true)
        localView.setUint32(14, crc, true)
        localView.setUint32(18, payload.byteLength, true)
        localView.setUint32(22, raw.byteLength, true)
        localView.setUint16(26, name.byteLength, true)
        localView.setUint16(28, localExtra.byteLength, true)
        local.set(name, 30)
        local.set(localExtra, 30 + name.byteLength)

        const central = new Uint8Array(46 + name.byteLength + centralExtra.byteLength)
        const centralView = new DataView(central.buffer)
        centralView.setUint32(0, 0x02014b50, true)
        centralView.setUint16(4, 20, true)
        centralView.setUint16(6, 20, true)
        centralView.setUint16(10, method, true)
        centralView.setUint32(16, crc, true)
        centralView.setUint32(20, payload.byteLength, true)
        centralView.setUint32(24, raw.byteLength, true)
        centralView.setUint16(28, name.byteLength, true)
        centralView.setUint16(30, centralExtra.byteLength, true)
        centralView.setUint32(42, offset, true)
        central.set(name, 46)
        central.set(centralExtra, 46 + name.byteLength)

        locals.push(local, payload)
        centrals.push(central)
        offset += local.byteLength + payload.byteLength
    }

    const localBlock = concat(locals)
    const centralBlock = concat(centrals)
    const commentBytes = encode(comment)
    const eocd = new Uint8Array(22 + commentBytes.byteLength)
    const eocdView = new DataView(eocd.buffer)
    eocdView.setUint32(0, 0x06054b50, true)
    eocdView.setUint16(8, entries.length, true)
    eocdView.setUint16(10, entries.length, true)
    eocdView.setUint32(12, centralBlock.byteLength, true)
    eocdView.setUint32(16, localBlock.byteLength, true)
    eocdView.setUint16(20, commentBytes.byteLength, true)
    eocd.set(commentBytes, 22)

    const archive = concat([localBlock, centralBlock, eocd])
    return archive.buffer.slice(0) as ArrayBuffer
}

describe('readZip', () => {
    it('round-trips a deflated entry', async () => {
        const text = 'hello '.repeat(200)
        const entries = await readZip(await buildZip([{ name: 'word/document.xml', text }]))
        expect(entryText(entries, 'word/document.xml')).toBe(text)
    })

    it('reads a stored entry', async () => {
        const entries = await readZip(
            await buildZip([{ name: '[Content_Types].xml', text: '<Types/>', stored: true }])
        )
        expect(entryText(entries, '[Content_Types].xml')).toBe('<Types/>')
    })

    it('reads several entries from one archive', async () => {
        const entries = await readZip(
            await buildZip([
                { name: 'a.txt', text: 'first' },
                { name: 'b.txt', text: 'second', stored: true },
                { name: 'nested/c.txt', text: 'third' }
            ])
        )
        expect([...entries.keys()]).toEqual(['a.txt', 'b.txt', 'nested/c.txt'])
        expect(entryText(entries, 'nested/c.txt')).toBe('third')
    })

    it('decodes non-ASCII text as UTF-8', async () => {
        const text = 'Ökonomie — naïve café \u{1f600}'
        const entries = await readZip(await buildZip([{ name: 'ünïcode.xml', text }]))
        expect(entryText(entries, 'ünïcode.xml')).toBe(text)
    })

    it('uses the local extra-field length, not the central one', async () => {
        const archive = await buildZip([
            { name: 'a.txt', text: 'padded local header', localExtra: 28, centralExtra: 4 },
            { name: 'b.txt', text: 'second entry', localExtra: 9, centralExtra: 0, stored: true }
        ])
        const entries = await readZip(archive)
        expect(entryText(entries, 'a.txt')).toBe('padded local header')
        expect(entryText(entries, 'b.txt')).toBe('second entry')
    })

    it('finds the directory past a trailing comment', async () => {
        const entries = await readZip(
            await buildZip([{ name: 'a.txt', text: 'commented' }], 'x'.repeat(400))
        )
        expect(entryText(entries, 'a.txt')).toBe('commented')
    })

    it('skips directory entries', async () => {
        const entries = await readZip(
            await buildZip([
                { name: 'word/', text: '', stored: true },
                { name: 'word/document.xml', text: 'body' }
            ])
        )
        expect([...entries.keys()]).toEqual(['word/document.xml'])
    })

    it('returns null for a missing entry', async () => {
        const entries = await readZip(await buildZip([{ name: 'a.txt', text: 'only' }]))
        expect(entryText(entries, 'word/document.xml')).toBeNull()
    })

    it('throws on a buffer that is not a zip', async () => {
        const junk = encode('this is definitely not a zip archive').buffer as ArrayBuffer
        await expect(readZip(junk)).rejects.toThrow(/not a zip/i)
    })

    it('throws on an empty buffer', async () => {
        await expect(readZip(new ArrayBuffer(0))).rejects.toThrow(/not a zip/i)
    })

    it('throws for an unsupported compression method', async () => {
        const archive = await buildZip([{ name: 'a.txt', text: 'stored', stored: true }])
        const view = new DataView(archive)
        const eocd = archive.byteLength - 22
        const central = view.getUint32(eocd + 16, true)
        view.setUint16(central + 10, 12, true)
        await expect(readZip(archive)).rejects.toThrow(/unsupported compression method/i)
    })

    it('throws when the archive is truncated', async () => {
        const archive = await buildZip([{ name: 'a.txt', text: 'truncated body here' }])
        const view = new DataView(archive)
        const eocd = archive.byteLength - 22
        const central = view.getUint32(eocd + 16, true)
        view.setUint32(central + 42, archive.byteLength - 4, true)
        await expect(readZip(archive)).rejects.toThrow(/damaged|truncated/i)
    })
})
