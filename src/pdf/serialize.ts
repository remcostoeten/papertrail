import { newBuf, putAscii, putBytes, takeBytes } from '@/font/binary'
import type { Buf } from '@/font/binary'
import { subsetByGlyphs, subsetTag } from '@/font/subset'
import { fmt } from './color'
import type { MarkRef, ObjRef, PdfDoc, PdfPage, StructElem, StructKid } from './doc'
import { FAMILY_NAMES } from './fonts'
import type { Face } from './fonts'
import type { PdfPhoto } from './photo'

const STYLE_SUFFIX = ['Regular', 'Bold', 'Italic', 'BoldItalic'] as const

export type PdfMeta = {
    title: string
    author: string
    subject: string
    lang: string
    /** Seconds since the epoch; passed in so serialization stays deterministic. */
    now?: number
}

type Chunk = string | Uint8Array

type Writer = {
    alloc(): number
    put(num: number, chunks: Chunk[]): void
    bodies: Chunk[][]
    count(): number
}

function newWriter(): Writer {
    const bodies: Chunk[][] = []
    let next = 1
    return {
        alloc(): number {
            const num = next
            next += 1
            return num
        },
        put(num: number, chunks: Chunk[]): void {
            bodies[num] = chunks
        },
        bodies,
        count(): number {
            return next
        }
    }
}

function escapeLiteral(text: string): string {
    return (
        text
            .replace(/[\\()]/g, '\\$&')
            // eslint-disable-next-line no-control-regex -- PDF string literals must escape control bytes
            .replace(/[\x00-\x1f\x7f]/g, ch => `\\${`00${ch.charCodeAt(0).toString(8)}`.slice(-3)}`)
    )
}

function utf16Hex(text: string): string {
    let hex = ''
    for (let i = 0; i < text.length; i++) {
        hex += text.charCodeAt(i).toString(16).padStart(4, '0')
    }
    return hex
}

/** ASCII stays a readable literal; anything else becomes a UTF-16BE hex string. */
export function pdfText(text: string): string {
    if (/^[\x20-\x7e]*$/.test(text)) return `(${escapeLiteral(text)})`
    return `<FEFF${utf16Hex(text).toUpperCase()}>`
}

function pad2(n: number): string {
    return String(n).padStart(2, '0')
}

function pdfDate(seconds: number): string {
    const d = new Date(seconds * 1000)
    return (
        `D:${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
        `${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
    )
}

function stream(dict: string, data: Chunk): Chunk[] {
    const prefix = dict ? `${dict} ` : ''
    return [`<< ${prefix}/Length ${data.length} >>\nstream\n`, data, '\nendstream']
}

const utf8 = new TextEncoder()

type FaceObjects = {
    face: Face
    fontNum: number
}

function widthArray(face: Face, cids: number[], scale: number): string {
    const runs: string[] = []
    let i = 0
    while (i < cids.length) {
        const start = cids[i] ?? 0
        const widths: number[] = []
        let cid = start
        while (i < cids.length && cids[i] === cid) {
            widths.push(Math.round((face.font.advances[cid] ?? 0) * scale))
            cid += 1
            i += 1
        }
        runs.push(`${start} [${widths.join(' ')}]`)
    }
    return runs.join(' ')
}

function toUnicodeCmap(face: Face, cids: number[]): string {
    const entries = cids
        .filter(cid => cid !== 0)
        .map(cid => {
            const code = face.toUnicode.get(cid)?.[0]
            // A surrogate pair stays a pair, so extracted text keeps astral characters intact.
            const utf16 = code === undefined ? '0000' : utf16Hex(String.fromCodePoint(code))
            return `<${cid.toString(16).padStart(4, '0')}> <${utf16}>`
        })

    const chunks: string[] = []
    for (let i = 0; i < entries.length; i += 100) {
        const slice = entries.slice(i, i + 100)
        chunks.push(`${slice.length} beginbfchar\n${slice.join('\n')}\nendbfchar`)
    }

    return (
        '/CIDInit /ProcSet findresource begin\n' +
        '12 dict begin\nbegincmap\n' +
        '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
        '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
        '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
        `${chunks.join('\n')}\n` +
        'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'
    )
}

function embedFace(writer: Writer, face: Face): FaceObjects {
    const cids = [...face.used].sort((a, b) => a - b)
    const subset = subsetByGlyphs(face.font, cids)
    const scale = 1000 / face.unitsPerEm
    const family = FAMILY_NAMES[face.slug].replace(/\s+/g, '')
    const psName = `${subsetTag(face.id)}+${family}-${STYLE_SUFFIX[face.style]}`

    const fontNum = writer.alloc()
    const cidFontNum = writer.alloc()
    const descriptorNum = writer.alloc()
    const fileNum = writer.alloc()
    const toUnicodeNum = writer.alloc()
    const cidToGidNum = writer.alloc()

    writer.put(fontNum, [
        `<< /Type /Font /Subtype /Type0 /BaseFont /${psName} /Encoding /Identity-H` +
            ` /DescendantFonts [${cidFontNum} 0 R] /ToUnicode ${toUnicodeNum} 0 R >>`
    ])

    writer.put(cidFontNum, [
        `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${psName}` +
            ' /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>' +
            ` /FontDescriptor ${descriptorNum} 0 R /DW 1000 /W [${widthArray(face, cids, scale)}]` +
            ` /CIDToGIDMap ${cidToGidNum} 0 R >>`
    ])

    const metrics = face.font.metrics
    const head = face.font.head
    const italic = face.style === 2 || face.style === 3
    // Nonsymbolic, plus Serif and Italic where they apply. Symbolic must stay clear.
    const flags = 32 | (metrics.isSerif ? 2 : 0) | (italic ? 64 : 0)
    const stemV = Math.round(50 + ((metrics.weightClass / 100) * (metrics.weightClass / 100)) / 1.5)

    writer.put(descriptorNum, [
        `<< /Type /FontDescriptor /FontName /${psName} /Flags ${flags}` +
            ` /FontBBox [${Math.round(head.xMin * scale)} ${Math.round(head.yMin * scale)}` +
            ` ${Math.round(head.xMax * scale)} ${Math.round(head.yMax * scale)}]` +
            ` /ItalicAngle ${Math.round(metrics.italicAngle)}` +
            ` /Ascent ${Math.round(metrics.ascender * scale)}` +
            ` /Descent ${Math.round(metrics.descender * scale)}` +
            ` /CapHeight ${Math.round(metrics.capHeight * scale)}` +
            ` /XHeight ${Math.round(metrics.xHeight * scale)}` +
            ` /StemV ${stemV} /FontFile2 ${fileNum} 0 R >>`
    ])

    writer.put(fileNum, stream(`/Length1 ${subset.bytes.length}`, subset.bytes))
    writer.put(toUnicodeNum, stream('', toUnicodeCmap(face, cids)))

    const maxCid = cids[cids.length - 1] ?? 0
    const map = new Uint8Array((maxCid + 1) * 2)
    cids.forEach(cid => {
        const gid = subset.glyphMap.get(cid) ?? 0
        map[cid * 2] = (gid >> 8) & 0xff
        map[cid * 2 + 1] = gid & 0xff
    })
    writer.put(cidToGidNum, stream('', map))

    return { face, fontNum }
}

type StructContext = {
    writer: Writer
    pageRefs: number[]
    annotRefs: number[][]
    /** ParentTree key -> the struct elements addressed by that key. */
    parentTree: Map<number, { single?: number; byMcid: number[] }>
    annotKeys: Map<string, number>
    nextKey: number
}

function isMark(kid: StructKid): kid is MarkRef {
    return kid.kind === 'mark'
}

function isObjRef(kid: StructKid): kid is ObjRef {
    return kid.kind === 'annot'
}

function writeStructElem(
    ctx: StructContext,
    elem: StructElem,
    parentNum: number,
    num: number
): void {
    const pages = new Set<number>()
    elem.kids.forEach(kid => {
        if (isMark(kid)) pages.add(kid.page)
        if (isObjRef(kid)) pages.add(kid.page)
    })
    const primaryPage = [...pages][0]

    const kidParts: string[] = []
    elem.kids.forEach(kid => {
        if (isMark(kid)) {
            const entry = ctx.parentTree.get(kid.page) ?? { byMcid: [] }
            entry.byMcid[kid.mcid] = num
            ctx.parentTree.set(kid.page, entry)
            kidParts.push(
                kid.page === primaryPage
                    ? String(kid.mcid)
                    : `<< /Type /MCR /Pg ${ctx.pageRefs[kid.page]} 0 R /MCID ${kid.mcid} >>`
            )
            return
        }
        if (isObjRef(kid)) {
            const annot = ctx.annotRefs[kid.page]?.[kid.link]
            if (annot === undefined) return
            const key = ctx.nextKey
            ctx.nextKey += 1
            ctx.parentTree.set(key, { single: num, byMcid: [] })
            ctx.annotKeys.set(`${kid.page}:${kid.link}`, key)
            kidParts.push(`<< /Type /OBJR /Pg ${ctx.pageRefs[kid.page]} 0 R /Obj ${annot} 0 R >>`)
            return
        }
        const childNum = ctx.writer.alloc()
        writeStructElem(ctx, kid, num, childNum)
        kidParts.push(`${childNum} 0 R`)
    })

    const extras = [
        elem.alt ? `/Alt ${pdfText(elem.alt)}` : '',
        elem.actual ? `/ActualText ${pdfText(elem.actual)}` : '',
        elem.lang ? `/Lang ${pdfText(elem.lang)}` : '',
        elem.title ? `/T ${pdfText(elem.title)}` : '',
        primaryPage !== undefined ? `/Pg ${ctx.pageRefs[primaryPage]} 0 R` : ''
    ]
        .filter(Boolean)
        .join(' ')

    ctx.writer.put(num, [
        `<< /Type /StructElem /S /${elem.type} /P ${parentNum} 0 R` +
            (extras ? ` ${extras}` : '') +
            ` /K [${kidParts.join(' ')}] >>`
    ])
}

function esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function xmpMetadata(meta: PdfMeta): string {
    return (
        '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n' +
        '<x:xmpmeta xmlns:x="adobe:ns:meta/">\n<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n' +
        '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
        `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(meta.title)}</rdf:li></rdf:Alt></dc:title>\n` +
        `<dc:creator><rdf:Seq><rdf:li>${esc(meta.author)}</rdf:li></rdf:Seq></dc:creator>\n` +
        `<dc:language><rdf:Bag><rdf:li>${esc(meta.lang)}</rdf:li></rdf:Bag></dc:language>\n` +
        '</rdf:Description>\n' +
        '<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">\n' +
        '<pdf:Producer>Papertrail</pdf:Producer>\n</rdf:Description>\n' +
        '<rdf:Description rdf:about="" xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/">\n' +
        '<pdfuaid:part>1</pdfuaid:part>\n</rdf:Description>\n' +
        '</rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>'
    )
}

function contentFor(page: PdfPage): string {
    return page.bg.concat(page.ops).join('\n')
}

export function serializePdf(doc: PdfDoc, photo: PdfPhoto | null, meta: PdfMeta): Uint8Array {
    const writer = newWriter()
    const catalogNum = writer.alloc()
    const pagesNum = writer.alloc()
    const structRootNum = writer.alloc()
    const parentTreeNum = writer.alloc()
    const metadataNum = writer.alloc()
    const infoNum = writer.alloc()

    const faces = doc.fonts.faces().filter(face => face.used.size > 1)
    const embedded = faces.map(face => embedFace(writer, face))
    const imageNum = photo ? writer.alloc() : 0

    const pageRefs = doc.pages.map(() => writer.alloc())
    const contentRefs = doc.pages.map(() => writer.alloc())
    const annotRefs = doc.pages.map(page => page.links.map(() => writer.alloc()))

    const fontRes = embedded.map(f => `/${f.face.id} ${f.fontNum} 0 R`).join(' ')

    const ctx: StructContext = {
        writer,
        pageRefs,
        annotRefs,
        parentTree: new Map(),
        annotKeys: new Map(),
        nextKey: doc.pages.length
    }
    const documentNum = writer.alloc()
    writeStructElem(ctx, doc.root, structRootNum, documentNum)

    doc.pages.forEach((page, i) => {
        page.links.forEach((link, li) => {
            const num = annotRefs[i]?.[li]
            if (num === undefined) return
            const key = ctx.annotKeys.get(`${i}:${li}`)
            writer.put(num, [
                `<< /Type /Annot /Subtype /Link /Border [0 0 0] /F 4` +
                    ` /Rect [${link.rect.map(fmt).join(' ')}]` +
                    ` /Contents ${pdfText(link.uri)}` +
                    (key === undefined ? '' : ` /StructParent ${key}`) +
                    ` /A << /S /URI /URI ${pdfText(link.uri)} >> >>`
            ])
        })

        const annots = annotRefs[i] ?? []
        writer.put(pageRefs[i] ?? 0, [
            `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${fmt(doc.geo.w)} ${fmt(doc.geo.h)}]` +
                ` /Resources << /Font << ${fontRes} >>` +
                (photo ? ` /XObject << /Im0 ${imageNum} 0 R >>` : '') +
                ' /ProcSet [/PDF /Text /ImageC] >>' +
                // Structure order is the tab order; assistive tech relies on it being declared.
                ` /Tabs /S /Contents ${contentRefs[i]} 0 R /StructParents ${i}` +
                (annots.length ? ` /Annots [${annots.map(n => `${n} 0 R`).join(' ')}]` : '') +
                ' >>'
        ])
        writer.put(contentRefs[i] ?? 0, stream('', contentFor(page)))
    })

    const nums: string[] = []
    ;[...ctx.parentTree.keys()]
        .sort((a, b) => a - b)
        .forEach(key => {
            const entry = ctx.parentTree.get(key)
            if (!entry) return
            if (entry.single !== undefined) {
                nums.push(`${key} ${entry.single} 0 R`)
                return
            }
            const refs: string[] = []
            for (let i = 0; i < entry.byMcid.length; i++) {
                refs.push(`${entry.byMcid[i] ?? documentNum} 0 R`)
            }
            nums.push(`${key} [${refs.join(' ')}]`)
        })

    writer.put(parentTreeNum, [`<< /Nums [${nums.join(' ')}] >>`])
    writer.put(structRootNum, [
        `<< /Type /StructTreeRoot /K [${documentNum} 0 R] /ParentTree ${parentTreeNum} 0 R` +
            ` /ParentTreeNextKey ${ctx.nextKey} >>`
    ])

    if (photo) {
        writer.put(imageNum, [
            ...stream(
                `/Type /XObject /Subtype /Image /Width ${photo.w} /Height ${photo.h}` +
                    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
                photo.bytes
            )
        ])
    }

    writer.put(pagesNum, [
        `<< /Type /Pages /Count ${doc.pages.length} /Kids [${pageRefs
            .map(n => `${n} 0 R`)
            .join(' ')}] >>`
    ])

    writer.put(metadataNum, stream('/Type /Metadata /Subtype /XML', utf8.encode(xmpMetadata(meta))))
    writer.put(infoNum, [
        `<< /Title ${pdfText(meta.title)} /Author ${pdfText(meta.author)}` +
            ` /Subject ${pdfText(meta.subject)} /Creator (Papertrail) /Producer (Papertrail)` +
            (meta.now === undefined
                ? ''
                : ` /CreationDate (${pdfDate(meta.now)}) /ModDate (${pdfDate(meta.now)})`) +
            ' >>'
    ])

    writer.put(catalogNum, [
        `<< /Type /Catalog /Pages ${pagesNum} 0 R /Lang ${pdfText(meta.lang)}` +
            ` /StructTreeRoot ${structRootNum} 0 R /MarkInfo << /Marked true >>` +
            ` /Metadata ${metadataNum} 0 R /ViewerPreferences << /DisplayDocTitle true >> >>`
    ])

    return assemble(writer, catalogNum, infoNum)
}

function putChunk(buf: Buf, chunk: Chunk): void {
    if (typeof chunk === 'string') putAscii(buf, chunk)
    else putBytes(buf, chunk)
}

function assemble(writer: Writer, catalogNum: number, infoNum: number): Uint8Array {
    const total = writer.count()
    const buf = newBuf(64 * 1024)
    putAscii(buf, '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')

    const offsets: number[] = []
    for (let num = 1; num < total; num++) {
        offsets[num] = buf.length
        putAscii(buf, `${num} 0 obj\n`)
        const body = writer.bodies[num] ?? ['<< >>']
        body.forEach(chunk => putChunk(buf, chunk))
        putAscii(buf, '\nendobj\n')
    }

    const xref = buf.length
    putAscii(buf, `xref\n0 ${total}\n0000000000 65535 f \n`)
    for (let num = 1; num < total; num++) {
        putAscii(buf, `${String(offsets[num] ?? 0).padStart(10, '0')} 00000 n \n`)
    }
    putAscii(
        buf,
        `trailer\n<< /Size ${total} /Root ${catalogNum} 0 R /Info ${infoNum} 0 R >>\n` +
            `startxref\n${xref}\n%%EOF`
    )

    return takeBytes(buf)
}
