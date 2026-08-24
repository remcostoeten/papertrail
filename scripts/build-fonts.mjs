/**
 * Regenerates `src/assets/fonts/` from the upstream font releases.
 *
 *   node scripts/build-fonts.mjs
 *
 * Downloads each family's release archive once into `.font-cache/`, pulls out the four
 * faces the app uses, subsets them to the code points a resume plausibly needs, and
 * writes the result plus a manifest. The checked-in output is what both the on-screen
 * sheet and the embedded PDF fonts are built from, so the two can never drift.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync, inflateRawSync } from 'node:zlib'
import { createServer } from 'vite'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(ROOT, '.font-cache')
const OUT = join(ROOT, 'src', 'assets', 'fonts')

const SOURCES = {
    sourceSerif: {
        url: 'https://github.com/adobe-fonts/source-serif/releases/download/4.005R/source-serif-4.005_Desktop.zip',
        prefix: 'source-serif-4.005_Desktop/TTF/'
    },
    sourceSans: {
        url: 'https://github.com/adobe-fonts/source-sans/releases/download/3.052R/TTF-source-sans-3.052R.zip',
        prefix: 'TTF/'
    },
    publicSans: {
        url: 'https://github.com/uswds/public-sans/releases/download/v2.001/public-sans-v2.001.zip',
        prefix: 'fonts/ttf/'
    },
    fraunces: {
        url: 'https://github.com/undercasetype/Fraunces/releases/download/1.000/UnderCaseType_Fraunces_1.000.zip',
        prefix: 'UnderCaseType_Fraunces_1.000/Fonts - Desktop/static/ttf/'
    }
}

const FACES = [
    [
        'source-serif-4',
        'Source Serif 4',
        'sourceSerif',
        {
            regular: 'SourceSerif4-Regular.ttf',
            bold: 'SourceSerif4-Bold.ttf',
            italic: 'SourceSerif4-It.ttf',
            bolditalic: 'SourceSerif4-BoldIt.ttf'
        }
    ],
    [
        'public-sans',
        'Public Sans',
        'publicSans',
        {
            regular: 'PublicSans-Regular.ttf',
            bold: 'PublicSans-Bold.ttf',
            italic: 'PublicSans-Italic.ttf',
            bolditalic: 'PublicSans-BoldItalic.ttf'
        }
    ],
    [
        'fraunces',
        'Fraunces',
        'fraunces',
        {
            regular: 'Fraunces72pt-Regular.ttf',
            bold: 'Fraunces72pt-Bold.ttf',
            italic: 'Fraunces72pt-Italic.ttf',
            bolditalic: 'Fraunces72pt-BoldItalic.ttf'
        }
    ],
    [
        'source-sans-3',
        'Source Sans 3',
        'sourceSans',
        {
            regular: 'SourceSans3-Regular.ttf',
            bold: 'SourceSans3-Bold.ttf',
            italic: 'SourceSans3-It.ttf',
            bolditalic: 'SourceSans3-BoldIt.ttf'
        }
    ]
]

const SUBFAMILY = {
    regular: 'Regular',
    bold: 'Bold',
    italic: 'Italic',
    bolditalic: 'Bold Italic'
}

/** Ranges and singletons a resume in a Latin-script language can reasonably need. */
const RANGES = [
    [0x0020, 0x007e],
    [0x00a0, 0x00ff],
    [0x0100, 0x017f],
    [0x0180, 0x024f],
    [0x0259, 0x0259],
    [0x02c6, 0x02c7],
    [0x02d8, 0x02dd],
    [0x0300, 0x0304],
    [0x0308, 0x0308],
    [0x030a, 0x030c],
    [0x2010, 0x2015],
    [0x2018, 0x201f],
    [0x2020, 0x2022],
    [0x2026, 0x2026],
    [0x2030, 0x2030],
    [0x2039, 0x203a],
    [0x2044, 0x2044],
    [0x2052, 0x2052],
    [0x20a0, 0x20bf],
    [0x2113, 0x2113],
    [0x2117, 0x2117],
    [0x2120, 0x2122],
    [0x2126, 0x2126],
    [0x212e, 0x212e],
    [0x2153, 0x215e],
    [0x2190, 0x2193],
    [0x21a9, 0x21aa],
    [0x2202, 0x2202],
    [0x2206, 0x2206],
    [0x220f, 0x220f],
    [0x2211, 0x2212],
    [0x2215, 0x2215],
    [0x2219, 0x221a],
    [0x221e, 0x221e],
    [0x2229, 0x222b],
    [0x2248, 0x2248],
    [0x2260, 0x2261],
    [0x2264, 0x2265],
    [0x25a0, 0x25a1],
    [0x25aa, 0x25ab],
    [0x25b2, 0x25b8],
    [0x25ca, 0x25ca],
    [0x25cf, 0x25cf],
    [0x2605, 0x2606],
    [0x2610, 0x2611],
    [0x2660, 0x2666],
    [0x2713, 0x2714],
    [0x2717, 0x2718],
    [0xfb01, 0xfb02]
]

function codePoints() {
    const out = []
    RANGES.forEach(([first, last]) => {
        for (let cp = first; cp <= last; cp++) out.push(cp)
    })
    return out
}

function readZip(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let eocd = -1
    for (let i = bytes.length - 22; i >= 0; i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            eocd = i
            break
        }
    }
    if (eocd < 0) throw new Error('not a zip archive')

    const count = view.getUint16(eocd + 10, true)
    let at = view.getUint32(eocd + 16, true)
    const entries = new Map()

    for (let i = 0; i < count; i++) {
        if (view.getUint32(at, true) !== 0x02014b50) break
        const method = view.getUint16(at + 10, true)
        const compressedSize = view.getUint32(at + 20, true)
        const nameLength = view.getUint16(at + 28, true)
        const extraLength = view.getUint16(at + 30, true)
        const commentLength = view.getUint16(at + 32, true)
        const localAt = view.getUint32(at + 42, true)
        const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength))

        const localNameLength = view.getUint16(localAt + 26, true)
        const localExtraLength = view.getUint16(localAt + 28, true)
        const dataAt = localAt + 30 + localNameLength + localExtraLength
        const raw = bytes.subarray(dataAt, dataAt + compressedSize)
        entries.set(name, method === 0 ? raw : inflateRawSync(raw))

        at += 46 + nameLength + extraLength + commentLength
    }
    return entries
}

/** Wraps an sfnt in a WOFF 1.0 container, which every browser reads and which halves the size. */
function toWoff(sfnt) {
    const view = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength)
    const flavor = view.getUint32(0)
    const numTables = view.getUint16(4)

    const tables = []
    let sfntSize = 12 + numTables * 16
    for (let i = 0; i < numTables; i++) {
        const at = 12 + i * 16
        const tag = view.getUint32(at)
        const checksum = view.getUint32(at + 4)
        const offset = view.getUint32(at + 8)
        const length = view.getUint32(at + 12)
        const raw = sfnt.subarray(offset, offset + length)
        const packed = deflateSync(raw, { level: 9 })
        tables.push({ tag, checksum, raw, data: packed.length < length ? packed : raw, length })
        sfntSize += Math.ceil(length / 4) * 4
    }

    let total = 44 + numTables * 20
    tables.forEach(t => {
        total = Math.ceil(total / 4) * 4 + t.data.length
    })
    total = Math.ceil(total / 4) * 4

    const out = Buffer.alloc(total)
    out.writeUInt32BE(0x774f4646, 0)
    out.writeUInt32BE(flavor, 4)
    out.writeUInt32BE(total, 8)
    out.writeUInt16BE(numTables, 12)
    out.writeUInt16BE(0, 14)
    out.writeUInt32BE(sfntSize, 16)
    out.writeUInt16BE(1, 20)
    out.writeUInt16BE(0, 22)

    let at = 44 + numTables * 20
    tables.forEach((table, i) => {
        at = Math.ceil(at / 4) * 4
        const entry = 44 + i * 20
        out.writeUInt32BE(table.tag, entry)
        out.writeUInt32BE(at, entry + 4)
        out.writeUInt32BE(table.data.length, entry + 8)
        out.writeUInt32BE(table.length, entry + 12)
        out.writeUInt32BE(table.checksum, entry + 16)
        Buffer.from(table.data).copy(out, at)
        at += table.data.length
    })
    return out
}

async function archiveFor(key) {
    const source = SOURCES[key]
    const cached = join(CACHE, `${key}.zip`)
    if (!existsSync(cached)) {
        mkdirSync(CACHE, { recursive: true })
        process.stdout.write(`downloading ${key}… `)
        const response = await fetch(source.url)
        if (!response.ok) throw new Error(`${source.url} -> HTTP ${response.status}`)
        writeFileSync(cached, Buffer.from(await response.arrayBuffer()))
        process.stdout.write('done\n')
    }
    return readZip(new Uint8Array(readFileSync(cached)))
}

async function main() {
    const server = await createServer({
        configFile: join(ROOT, 'vite.config.ts'),
        root: ROOT,
        server: { middlewareMode: true },
        appType: 'custom',
        logLevel: 'error'
    })

    try {
        const { parseTtf } = await server.ssrLoadModule('/src/font/parse.ts')
        const { subsetFont } = await server.ssrLoadModule('/src/font/subset.ts')

        mkdirSync(OUT, { recursive: true })
        const wanted = codePoints()
        const archives = {}
        const manifest = []

        for (const [slug, family, sourceKey, faces] of FACES) {
            archives[sourceKey] ??= await archiveFor(sourceKey)
            const zip = archives[sourceKey]
            const prefix = SOURCES[sourceKey].prefix

            for (const [style, fileName] of Object.entries(faces)) {
                const raw = zip.get(prefix + fileName)
                if (!raw)
                    throw new Error(`missing ${prefix}${fileName} in the ${sourceKey} archive`)

                const font = parseTtf(new Uint8Array(raw), family)
                const { bytes } = subsetFont(font, wanted, {
                    family,
                    subfamily: SUBFAMILY[style]
                })
                const woff = toWoff(bytes)
                const out = `${slug}-${style}.woff`
                writeFileSync(join(OUT, out), woff)
                manifest.push({
                    file: out,
                    family,
                    style,
                    unitsPerEm: font.head.unitsPerEm,
                    bytes: woff.length,
                    sfntBytes: bytes.length,
                    sha256: createHash('sha256').update(woff).digest('hex').slice(0, 16)
                })
                console.log(
                    `${out.padEnd(34)} ${(raw.length / 1024).toFixed(0).padStart(4)}KB -> subset ${(bytes.length / 1024).toFixed(0).padStart(3)}KB -> woff ${(woff.length / 1024).toFixed(0).padStart(3)}KB`
                )
            }
        }

        writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
        const total = manifest.reduce((sum, entry) => sum + entry.bytes, 0)
        console.log(`\n${manifest.length} faces, ${(total / 1024).toFixed(0)}KB total`)
    } finally {
        await server.close()
    }
}

await main()
