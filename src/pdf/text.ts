import { fmt } from './color'
import { ensure, fillRect } from './doc'
import type { Column, PdfDoc, PdfPage, TextBase } from './doc'
import { advanceOf, glyphsFor, styleIndex } from './fonts'
import type { Face, Glyph, StyleIndex } from './fonts'

export type Align = 'left' | 'right' | 'center'

export type Part = {
    text: string
    glyphs: Glyph[]
    space: boolean
    face: Face
    size: number
    color: string
    tc: number
    underline: boolean
    href: string | null
    width: number
}

export type Run = {
    text: string
    bold?: boolean
    italic?: boolean
    underline?: boolean
    href?: string | null
    color?: string
}

export type Line = {
    parts: Part[]
    width: number
}

type PartExtra = {
    underline?: boolean
    href?: string | null
    color?: string
}

/** Identity-H addresses glyphs by two-byte code, so every string is written as hex. */
function hexGlyphs(glyphs: Glyph[]): string {
    let out = ''
    glyphs.forEach(glyph => {
        out += glyph.gid.toString(16).padStart(4, '0')
    })
    return out
}

export function faceOf(doc: PdfDoc, base: TextBase, si: StyleIndex): Face {
    return doc.fonts.get(base.fam, si)
}

export function emitPart(page: PdfPage, x: number, baseline: number, part: Part): void {
    page.ops.push(
        `BT /${part.face.id} ${fmt(part.size)} Tf ` +
            `${part.color} rg ${fmt(part.tc)} Tc 1 0 0 1 ` +
            `${fmt(x)} ${fmt(baseline)} Tm <${hexGlyphs(part.glyphs)}> Tj ET`
    )
    if (part.underline) {
        fillRect(
            page.bg,
            x,
            baseline - part.size * 0.13,
            part.width,
            Math.max(0.4, part.size * 0.045),
            part.color
        )
    }
    if (part.href) {
        page.links.push({
            rect: [x, baseline - part.size * 0.25, x + part.width, baseline + part.size * 0.85],
            uri: part.href
        })
    }
}

export function makePart(
    doc: PdfDoc,
    text: string,
    base: TextBase,
    si: StyleIndex,
    extra?: PartExtra
): Part {
    const face = faceOf(doc, base, si)
    const glyphs = glyphsFor(face, text)
    let advance = 0
    glyphs.forEach(glyph => {
        advance += advanceOf(face, glyph.gid)
    })

    return {
        text,
        glyphs,
        space: /^\s+$/.test(text),
        face,
        size: base.size,
        color: extra?.color ?? base.color,
        tc: base.tc,
        underline: extra?.underline ?? false,
        href: extra?.href ?? null,
        width: (advance * base.size) / 1000 + base.tc * glyphs.length
    }
}

export function makeParts(doc: PdfDoc, runs: Run[], base: TextBase): Part[] {
    const out: Part[] = []
    runs.forEach(run => {
        const si = styleIndex(!!run.bold, !!run.italic)
        run.text.split(/(\s+)/).forEach(chunk => {
            if (!chunk) return
            out.push(
                makePart(doc, chunk, base, si, {
                    underline: !!(run.underline || run.href),
                    href: run.href ?? null,
                    color: run.href && base.linkColor ? base.linkColor : (run.color ?? base.color)
                })
            )
        })
    })
    return out
}

function partStyle(part: Part): StyleIndex {
    return part.face.style
}

export function splitLongPart(doc: PdfDoc, part: Part, maxWidth: number): Part[] {
    const chars = Array.from(part.text)
    const pieces: string[] = []
    let buffer = ''

    chars.forEach(ch => {
        const next = buffer + ch
        const trial = makePart(
            doc,
            next,
            { fam: part.face.slug, size: part.size, color: part.color, tc: part.tc },
            partStyle(part)
        )
        if (buffer && trial.width > maxWidth) {
            pieces.push(buffer)
            buffer = ch
            return
        }
        buffer = next
    })
    if (buffer) pieces.push(buffer)

    return pieces.map(text =>
        makePart(
            doc,
            text,
            { fam: part.face.slug, size: part.size, color: part.color, tc: part.tc },
            partStyle(part),
            { underline: part.underline, href: part.href, color: part.color }
        )
    )
}

export function wrapParts(doc: PdfDoc, parts: Part[], maxWidth: number): Line[] {
    const lines: Line[] = []
    let line: Part[] = []
    let width = 0

    function flush(): void {
        while (line.length && line[line.length - 1]?.space) {
            width -= line[line.length - 1]?.width ?? 0
            line.pop()
        }
        if (line.length) lines.push({ parts: line, width })
        line = []
        width = 0
    }

    parts.forEach(part => {
        if (part.space) {
            if (!line.length) return
            line.push(part)
            width += part.width
            return
        }
        const queue = part.width > maxWidth ? splitLongPart(doc, part, maxWidth) : [part]
        queue.forEach(piece => {
            if (width + piece.width > maxWidth && line.length) flush()
            line.push(piece)
            width += piece.width
        })
    })
    flush()
    return lines
}

export function drawLine(
    page: PdfPage,
    x: number,
    top: number,
    lineHeight: number,
    size: number,
    parts: Part[],
    align: Align | undefined,
    maxWidth: number,
    lineWidth: number
): void {
    let cursor = x
    if (align === 'right') cursor = x + maxWidth - lineWidth
    else if (align === 'center') cursor = x + (maxWidth - lineWidth) / 2

    const baseline = top - (lineHeight - size) / 2 - size * 0.78
    parts.forEach(part => {
        if (!part.space) emitPart(page, cursor, baseline, part)
        cursor += part.width
    })
}

export function flowLines(
    doc: PdfDoc,
    col: Column,
    lines: Line[],
    lineHeight: number,
    size: number,
    indent?: number,
    align?: Align
): void {
    lines.forEach(line => {
        ensure(doc, col, lineHeight)
        drawLine(
            doc.page(col.page),
            col.x + (indent ?? 0),
            col.y,
            lineHeight,
            size,
            line.parts,
            align,
            col.w - (indent ?? 0),
            line.width
        )
        col.y -= lineHeight
    })
}

export type FlowTextOptions = {
    leading?: number
    indent?: number
    align?: Align
}

export function flowRuns(
    doc: PdfDoc,
    col: Column,
    runs: Run[],
    base: TextBase,
    opts: FlowTextOptions = {}
): void {
    if (!runs.some(run => run.text.trim())) return
    const lineHeight = base.size * (opts.leading ?? 1.35)
    const lines = wrapParts(doc, makeParts(doc, runs, base), col.w - (opts.indent ?? 0))
    flowLines(doc, col, lines, lineHeight, base.size, opts.indent, opts.align)
}

export function flowText(
    doc: PdfDoc,
    col: Column,
    text: string,
    base: TextBase,
    opts: FlowTextOptions = {}
): void {
    flowRuns(doc, col, [{ text: String(text || '') }], base, opts)
}
