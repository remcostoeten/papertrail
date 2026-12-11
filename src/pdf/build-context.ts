import { ACCENTS, SIZES, spacingScale } from '@/core/constants'
import { styleOf } from '@/core/style'
import type { PaintKey, Style } from '@/core/style'
import type { Resume } from '@/core/types'
import { rgbOf } from './color'
import { beginContent, closeElem, discardIfEmpty, endContent, newDoc, openElem } from './doc'
import type { Column, PdfDoc, TextBase } from './doc'
import { PDF_FAMS } from './fonts'
import type { FamilySlug, FontSet } from './fonts'
import { geometryOf } from './page'
import type { PageGeometry } from './page'
import { flowRich } from './rich'
import type { Part } from './text'

export type Cell = {
    parts: Part[]
    width: number
}

export type BuildContext = {
    doc: PdfDoc
    geo: PageGeometry
    st: Style
    fams: { head: FamilySlug; body: FamilySlug }
    em: number
    sp: number
    accentHex: string
    accent: string
    ink: string
    muted: string
    faint: string
    hairline: string
    paints: Record<PaintKey, string>
    headingColor: string
    nameColor: string
    linkColor: string
    body: (size: number, color?: string) => TextBase
    head: (size: number, color?: string) => TextBase
    styledRich: (col: Column, html: string, size: number) => void
    tagged: (col: Column, type: string, attrs: object, draw: () => void) => void
}

export function splitList(raw: string): string[] {
    return raw
        .split(',')
        .map(x => x.trim())
        .filter(Boolean)
}

export function totalWidth(parts: Part[]): number {
    return parts.reduce((sum, part) => sum + part.width, 0)
}

export function createBuildContext(state: Resume, fonts: FontSet): BuildContext {
    const s = state.settings
    const st = styleOf(s.template)
    const fams = PDF_FAMS[s.font] || PDF_FAMS.serif
    const em = 11 * (SIZES[s.size] || 1)
    const sp = spacingScale(s.spacing)
    const accentHex = s.accent || ACCENTS[0]
    const accent = rgbOf(accentHex)
    const ink = rgbOf('#1A1A1A')
    const muted = rgbOf('#555555')
    const faint = rgbOf('#666666')
    const hairline = rgbOf('#C4CBD3')
    const paints: Record<PaintKey, string> = { accent, ink, hairline }
    const headingColor = st.headingAccent ? accent : ink
    const nameColor = st.nameAccent ? accent : ink
    const linkColor = st.linkAccent ? accent : ink

    const geo = geometryOf(s)
    const doc = newDoc(fonts, geo)

    function body(size: number, color?: string): TextBase {
        return { fam: fams.body, size, color: color ?? ink, tc: 0 }
    }

    function head(size: number, color?: string): TextBase {
        return { fam: fams.head, size, color: color ?? ink, tc: 0 }
    }

    function styledRich(col: Column, html: string, size: number): void {
        const base = body(size)
        base.linkColor = linkColor
        flowRich(doc, col, html, base, size * 0.35)
    }

    /** Draws one tagged block: opens the element, marks the content, restores the stack. */
    function tagged(col: Column, type: string, attrs: object, draw: () => void): void {
        const elem = openElem(doc, type, attrs)
        beginContent(doc, elem, col.page)
        draw()
        endContent(doc)
        closeElem(doc)
        discardIfEmpty(doc, elem)
    }

    return {
        doc,
        geo,
        st,
        fams,
        em,
        sp,
        accentHex,
        accent,
        ink,
        muted,
        faint,
        hairline,
        paints,
        headingColor,
        nameColor,
        linkColor,
        body,
        head,
        styledRich,
        tagged
    }
}
