import { parseTtf } from '@/font/parse'
import type { TtfFont } from '@/font/parse'
import { woffToSfnt } from '@/font/woff'
import type { FontKey } from '@/core/types'

export type FamilySlug = 'source-serif-4' | 'public-sans' | 'fraunces' | 'source-sans-3'

export type StyleIndex = 0 | 1 | 2 | 3

export const STYLE_FILES = ['regular', 'bold', 'italic', 'bolditalic'] as const

/** Which vendored family backs each typeface option, for headings and for body copy. */
export const PDF_FAMS: Record<FontKey, { head: FamilySlug; body: FamilySlug }> = {
    serif: { head: 'source-serif-4', body: 'source-serif-4' },
    sans: { head: 'public-sans', body: 'public-sans' },
    mix: { head: 'fraunces', body: 'source-sans-3' }
}

export const FAMILY_NAMES: Record<FamilySlug, string> = {
    'source-serif-4': 'Source Serif 4',
    'public-sans': 'Public Sans',
    fraunces: 'Fraunces',
    'source-sans-3': 'Source Sans 3'
}

export type Face = {
    id: string
    slug: FamilySlug
    style: StyleIndex
    font: TtfFont
    unitsPerEm: number
    /** Glyph ids this document draws with the face; drives subsetting at serialize time. */
    used: Set<number>
    /** Glyph id -> the code points that produced it, for the ToUnicode CMap. */
    toUnicode: Map<number, number[]>
}

export type FontSet = {
    get(slug: FamilySlug, style: StyleIndex): Face
    faces(): Face[]
}

export type FontLoader = (slug: FamilySlug, style: StyleIndex) => Promise<Uint8Array>

const parsed = new Map<string, TtfFont>()

export function faceId(slug: FamilySlug, style: StyleIndex): string {
    return `${slug}-${STYLE_FILES[style]}`
}

export function styleIndex(bold: boolean, italic: boolean): StyleIndex {
    return ((bold ? 1 : 0) + (italic ? 2 : 0)) as StyleIndex
}

export function registerFont(slug: FamilySlug, style: StyleIndex, font: TtfFont): void {
    parsed.set(faceId(slug, style), font)
}

export function isFontRegistered(slug: FamilySlug, style: StyleIndex): boolean {
    return parsed.has(faceId(slug, style))
}

/** Families a given set of settings can reach, so only those get downloaded. */
export function familiesFor(font: FontKey): FamilySlug[] {
    const pair = PDF_FAMS[font] ?? PDF_FAMS.serif
    return pair.head === pair.body ? [pair.head] : [pair.head, pair.body]
}

export async function loadFamilies(families: FamilySlug[], load: FontLoader): Promise<void> {
    const jobs: Promise<void>[] = []
    families.forEach(slug => {
        STYLE_FILES.forEach((_, i) => {
            const style = i as StyleIndex
            if (isFontRegistered(slug, style)) return
            jobs.push(
                load(slug, style)
                    .then(woffToSfnt)
                    .then(bytes => {
                        registerFont(slug, style, parseTtf(bytes, FAMILY_NAMES[slug]))
                    })
            )
        })
    })
    await Promise.all(jobs)
}

export function createFontSet(): FontSet {
    const live = new Map<string, Face>()

    return {
        get(slug: FamilySlug, style: StyleIndex): Face {
            const id = faceId(slug, style)
            const existing = live.get(id)
            if (existing) return existing

            const font = parsed.get(id)
            if (!font) throw new Error(`font ${id} was not loaded before export`)
            const face: Face = {
                id,
                slug,
                style,
                font,
                unitsPerEm: font.head.unitsPerEm || 1000,
                used: new Set([0]),
                toUnicode: new Map()
            }
            live.set(id, face)
            return face
        },
        faces(): Face[] {
            return [...live.values()]
        }
    }
}

export type Glyph = {
    gid: number
    /** Code points behind this glyph, so extracted text stays faithful. */
    code: number
}

/** Maps text to glyph ids in `face`, replacing unavailable display glyphs with `?`. */
export function glyphsFor(face: Face, text: string): Glyph[] {
    const out: Glyph[] = []
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 0
        const displayCode = face.font.cmap.has(code) ? code : 0x3f
        const gid = face.font.cmap.get(displayCode) ?? 0
        out.push({ gid, code: displayCode })
        face.used.add(gid)
        const seen = face.toUnicode.get(gid)
        if (!seen) face.toUnicode.set(gid, [displayCode])
        else if (!seen.includes(displayCode)) seen.push(displayCode)
    }
    return out
}

/** Advance width in 1/1000 em, the unit PDF text space works in. */
export function advanceOf(face: Face, gid: number): number {
    return ((face.font.advances[gid] ?? 0) * 1000) / face.unitsPerEm
}

export function glyphsWidth(face: Face, glyphs: Glyph[], size: number, tracking?: number): number {
    let total = 0
    glyphs.forEach(glyph => {
        total += advanceOf(face, glyph.gid)
    })
    return (total * size) / 1000 + (tracking ?? 0) * glyphs.length
}

/** Code points the face cannot render, so the UI can warn before export. */
export function unsupportedIn(face: Face, text: string): number[] {
    const out: number[] = []
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 0
        if (code === 10 || code === 13 || code === 9) continue
        if (!face.font.cmap.has(code) && !out.includes(code)) out.push(code)
    }
    return out
}
