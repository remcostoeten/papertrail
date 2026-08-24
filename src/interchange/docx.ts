import { ACCENTS, SIZES } from '@/core/constants'
import { styleOf } from '@/core/style'
import type { PaintKey } from '@/core/style'
import { splitList, tableLayout } from '@/core/table'
import type { TableLine } from '@/core/table'
import { hasEntries } from '@/core/types'
import type {
    DetailEntry,
    DetailSection,
    FontKey,
    LanguagesSection,
    MatrixSection,
    Resume,
    Section
} from '@/core/types'
import { PAGE_SIZES, marginBox } from '@/pdf/page'
import { inlineRuns } from '@/pdf/rich'
import { parseRich } from '@/pdf/rich'
import type { RichBlock } from '@/pdf/rich'
import { safeHref } from '@/shared/sanitize'
import { writeZip } from './zip-write'

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const REL_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PKG_REL_TYPE = 'http://schemas.openxmlformats.org/package/2006/relationships'
const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types'

const TWIPS_PER_PT = 20
const INK = '1A1A1A'
const MUTED = '555555'
const FAINT = '666666'
const HAIRLINE = 'C4CBD3'

/** Fonts Word is likely to have; the vendored families are not embedded in a .docx. */
const WORD_FONTS: Record<FontKey, { head: string; body: string }> = {
    serif: { head: 'Georgia', body: 'Georgia' },
    sans: { head: 'Arial', body: 'Arial' },
    mix: { head: 'Georgia', body: 'Arial' }
}

const STANDARD_LABELS = new Set([
    'email',
    'phone',
    'location',
    'website',
    'linkedin',
    'github',
    'extra',
    ''
])

const BULLET_NUM = 1
const DECIMAL_NUM = 2

type RunStyle = {
    bold?: boolean
    italic?: boolean
    underline?: boolean
    size?: number
    color?: string
    font?: string
    tracking?: number
    caps?: boolean
    href?: string
}

type ParaStyle = {
    styleId?: string
    align?: 'left' | 'right' | 'center'
    before?: number
    after?: number
    pageBreakBefore?: boolean
    keepNext?: boolean
    keepLines?: boolean
    rightTab?: number
    borderBottom?: { color: string; size: number }
    numId?: number
    level?: number
    indent?: number
}

function esc(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function twips(pt: number): number {
    return Math.round(pt * TWIPS_PER_PT)
}

function halfPoints(pt: number): number {
    return Math.round(pt * 2)
}

function hex(color: string): string {
    return color.replace(/^#/, '').toUpperCase()
}

/**
 * Builds a Word document from a resume. The layout is a single ATS-friendly flow — no
 * sidebar, no chips, no photo — with the template's fonts, sizes, accent colour and page
 * geometry carried across so the file still reads as the same resume.
 */
export function buildDocx(resume: Resume): Uint8Array<ArrayBuffer> {
    const s = resume.settings
    const st = styleOf(s.template)
    const em = 11 * (SIZES[s.size] || 1)
    const accent = hex(s.accent || ACCENTS[0])
    const fonts = WORD_FONTS[s.font] || WORD_FONTS.serif
    const page = PAGE_SIZES[s.pageSize] ?? PAGE_SIZES.a4
    const margin = marginBox(s.margin)
    const contentTwips = twips(page.w - margin.x * 2)
    const paints: Record<PaintKey, string> = { accent, ink: INK, hairline: HAIRLINE }
    const headingColor = st.headingAccent ? accent : INK
    const linkColor = st.linkAccent ? accent : INK

    const rels: { id: string; target: string }[] = []
    const body: string[] = []

    function linkRel(href: string): string {
        const id = `rId${rels.length + 1}`
        rels.push({ id, target: href })
        return id
    }

    function rPr(style: RunStyle): string {
        const parts: string[] = []
        if (style.font) parts.push(`<w:rFonts w:ascii="${style.font}" w:hAnsi="${style.font}"/>`)
        if (style.bold) parts.push('<w:b/>')
        if (style.italic) parts.push('<w:i/>')
        if (style.underline) parts.push('<w:u w:val="single"/>')
        if (style.caps) parts.push('<w:caps/>')
        if (style.color) parts.push(`<w:color w:val="${style.color}"/>`)
        if (style.tracking) parts.push(`<w:spacing w:val="${style.tracking}"/>`)
        if (style.size) parts.push(`<w:sz w:val="${style.size}"/><w:szCs w:val="${style.size}"/>`)
        return parts.length ? `<w:rPr>${parts.join('')}</w:rPr>` : ''
    }

    function text(value: string): string {
        return `<w:t xml:space="preserve">${esc(value)}</w:t>`
    }

    function run(value: string, style: RunStyle = {}): string {
        if (!value) return ''
        const href = style.href ? safeHref(style.href) : ''
        const inner = `<w:r>${rPr({ ...style, ...(href ? { color: linkColor, underline: true } : {}) })}${text(value)}</w:r>`
        return href ? `<w:hyperlink r:id="${linkRel(href)}">${inner}</w:hyperlink>` : inner
    }

    /** A one-line value with its inline bold / italic / link markup laid over `style`. */
    function runs(value: string, style: RunStyle = {}): string {
        return inlineRuns(value, {
            bold: style.bold,
            italic: style.italic,
            underline: style.underline,
            href: style.href
        })
            .map(r =>
                run(r.text, {
                    ...style,
                    bold: r.bold,
                    italic: r.italic,
                    underline: r.underline,
                    href: r.href ?? undefined
                })
            )
            .join('')
    }

    function tab(): string {
        return '<w:r><w:tab/></w:r>'
    }

    function pPr(style: ParaStyle): string {
        const parts: string[] = []
        if (style.styleId) parts.push(`<w:pStyle w:val="${style.styleId}"/>`)
        if (style.keepNext) parts.push('<w:keepNext/>')
        if (style.keepLines) parts.push('<w:keepLines/>')
        if (style.pageBreakBefore) parts.push('<w:pageBreakBefore/>')
        if (style.numId !== undefined) {
            parts.push(
                `<w:numPr><w:ilvl w:val="${style.level ?? 0}"/><w:numId w:val="${style.numId}"/></w:numPr>`
            )
        }
        if (style.borderBottom) {
            parts.push(
                `<w:pBdr><w:bottom w:val="single" w:sz="${style.borderBottom.size}" w:space="2" w:color="${style.borderBottom.color}"/></w:pBdr>`
            )
        }
        if (style.rightTab) {
            parts.push(`<w:tabs><w:tab w:val="right" w:pos="${style.rightTab}"/></w:tabs>`)
        }
        if (style.before !== undefined || style.after !== undefined) {
            parts.push(`<w:spacing w:before="${style.before ?? 0}" w:after="${style.after ?? 0}"/>`)
        }
        if (style.indent) parts.push(`<w:ind w:left="${style.indent}"/>`)
        if (style.align && style.align !== 'left') {
            parts.push(`<w:jc w:val="${style.align === 'center' ? 'center' : 'right'}"/>`)
        }
        return parts.length ? `<w:pPr>${parts.join('')}</w:pPr>` : ''
    }

    function para(runs: string, style: ParaStyle = {}): string {
        return `<w:p>${pPr(style)}${runs}</w:p>`
    }

    function push(xml: string): void {
        if (xml) body.push(xml)
    }

    const bodySize = halfPoints(em)

    function richParas(html: string, size: number, flow: ParaStyle): void {
        const blocks: RichBlock[] = parseRich(html)
        blocks.forEach(block => {
            const runs = block.runs
                .map(r =>
                    run(r.text, {
                        bold: r.bold,
                        italic: r.italic,
                        underline: r.underline,
                        size,
                        href: r.href ?? undefined
                    })
                )
                .join('')
            if (block.type === 'li') {
                push(
                    para(runs, {
                        ...flow,
                        numId: block.ordered ? DECIMAL_NUM : BULLET_NUM,
                        level: Math.max(0, block.level - 1),
                        after: twips(em * 0.15)
                    })
                )
                return
            }
            push(para(runs, { ...flow, after: twips(em * 0.25), indent: twips(block.level * em) }))
        })
    }

    const p = resume.personal
    const name = p.name || 'Your Name'
    push(
        para(
            runs(name, {
                bold: true,
                size: halfPoints(em * st.nameScale),
                color: st.nameAccent ? accent : INK,
                font: fonts.head
            }),
            { styleId: 'Title', align: st.headAlign, after: twips(em * 0.2) }
        )
    )
    if (p.title) {
        push(
            para(
                runs(p.title, {
                    size: halfPoints(em * 1.05),
                    color: st.titleMuted ? '444444' : INK,
                    bold: st.titleStrong,
                    font: st.titleStrong ? fonts.head : fonts.body
                }),
                { align: st.headAlign, after: twips(em * 0.3) }
            )
        )
    }
    const contacts = p.contacts
        .filter(c => c.value)
        .map(c => {
            const label = c.label.trim()
            return STANDARD_LABELS.has(label.toLowerCase()) ? c.value : `${label}: ${c.value}`
        })
    if (contacts.length) {
        push(
            para(
                contacts
                    .map((c, i) =>
                        runs(i ? ` · ${c}` : c, {
                            size: halfPoints(em * 0.82),
                            color: st.contactInk ? INK : MUTED,
                            font: fonts.head
                        })
                    )
                    .join(''),
                { align: st.headAlign, after: twips(em * 0.6) }
            )
        )
    }
    if (st.headerRule !== 'none') {
        push(
            para('', {
                after: twips(em * 0.4),
                borderBottom: {
                    color: paints[st.headerRule],
                    size: Math.max(4, st.headerRuleWeight * 8)
                }
            })
        )
    }

    function heading(sec: Section, first: boolean): void {
        const size = em * st.headingScale
        push(
            para(
                runs(sec.title || ' ', {
                    bold: st.headingBold,
                    caps: true,
                    size: halfPoints(size),
                    color: headingColor,
                    font: fonts.head,
                    tracking: twips(size * st.headingTracking)
                }),
                {
                    styleId: 'Heading1',
                    keepNext: true,
                    pageBreakBefore: Boolean(sec.pageBreak),
                    before: first || sec.pageBreak ? 0 : twips(em * st.sectionGap),
                    after: twips(em * st.headingAfter),
                    borderBottom: {
                        color: paints[st.ruleColor],
                        size: Math.max(4, st.ruleWeight * 8)
                    }
                }
            )
        )
    }

    function entryTail(entry: DetailEntry, keep: ParaStyle): void {
        const href = safeHref(entry.link ?? '')
        if (href) {
            push(
                para(
                    run((entry.link ?? '').replace(/^https?:\/\//, ''), {
                        size: halfPoints(em * 0.88),
                        href
                    }),
                    {
                        ...keep,
                        after: twips(em * 0.1)
                    }
                )
            )
        }
        if (entry.desc) richParas(entry.desc, halfPoints(em * st.descScale), keep)
    }

    function entries(sec: DetailSection): void {
        const keep: ParaStyle = sec.keepTogether ? { keepLines: true, keepNext: true } : {}
        const visible = sec.entries.filter(entry => !entry.hidden)
        visible.forEach((entry, i) => {
            const dates = [entry.start, entry.end].filter(Boolean).join(' — ')
            const role = entry.role || 'Untitled'
            const before = i ? twips(em * st.entryGap) : 0
            const titleStyle: ParaStyle = {
                keepNext: true,
                keepLines: Boolean(sec.keepTogether),
                rightTab: contentTwips,
                before,
                after: twips(em * 0.1)
            }
            if (st.entryLayout === 'role-first') {
                const sub = [entry.org, entry.loc].filter(Boolean).join(' · ')
                push(
                    para(
                        runs(role, { bold: true, size: bodySize }) +
                            (dates
                                ? tab() + runs(dates, { size: halfPoints(em * 0.8), color: FAINT })
                                : ''),
                        titleStyle
                    )
                )
                if (sub) {
                    push(
                        para(
                            runs(sub, { italic: true, size: halfPoints(em * 0.92), color: MUTED }),
                            {
                                ...keep,
                                keepNext: true,
                                after: twips(em * st.descGap)
                            }
                        )
                    )
                }
            } else {
                const primary = entry.org || role
                const secondary = entry.org ? role : ''
                const leftRuns =
                    runs(primary, { bold: true, size: bodySize }) +
                    (entry.loc ? runs(` | ${entry.loc}`, { size: bodySize, color: MUTED }) : '')
                push(
                    para(
                        leftRuns +
                            (dates
                                ? tab() + runs(dates, { italic: true, size: halfPoints(em * 0.95) })
                                : ''),
                        titleStyle
                    )
                )
                if (secondary) {
                    push(
                        para(runs(secondary, { bold: true, size: halfPoints(em * 0.95) }), {
                            ...keep,
                            keepNext: true,
                            after: twips(em * st.descGap)
                        })
                    )
                }
            }
            const tailKeep: ParaStyle = sec.keepTogether ? { keepLines: true } : {}
            entryTail(entry, tailKeep)
        })
    }

    function languages(sec: LanguagesSection): void {
        sec.entries
            .filter(entry => entry.lang)
            .forEach(entry => {
                push(
                    para(
                        runs(entry.lang, { bold: true, size: halfPoints(em * 0.92) }) +
                            (entry.level
                                ? runs(` — ${entry.level}`, {
                                      size: halfPoints(em * 0.83),
                                      color: FAINT
                                  })
                                : ''),
                        { after: twips(em * 0.2), keepLines: Boolean(sec.keepTogether) }
                    )
                )
            })
    }

    function matrix(sec: MatrixSection): void {
        const layout = tableLayout(sec)
        if (!layout.lines.length) return
        const size = halfPoints(em * 0.92)
        const keep: ParaStyle = sec.keepTogether ? { keepLines: true, keepNext: true } : {}

        if (layout.mode === 'list') {
            layout.lines.forEach(line => {
                if (line.subhead) {
                    push(
                        para(runs(line.cells[0]?.text ?? '', { bold: true, size }), {
                            ...keep,
                            before: twips(em * 0.4),
                            after: twips(em * 0.15)
                        })
                    )
                    return
                }
                const label = line.cells[0]?.text ?? ''
                const values = line.cells[1]?.text ?? ''
                push(
                    para(
                        (label ? runs(`${label}: `, { bold: true, size }) : '') +
                            runs(values, { size }),
                        {
                            ...keep,
                            after: twips(em * 0.25)
                        }
                    )
                )
            })
            return
        }

        const weightSum = layout.weights.reduce((sum, w) => sum + w, 0) || layout.count
        const widths = layout.weights.map(w => Math.round((contentTwips * w) / weightSum))
        const grid = `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`

        function cell(content: string, width: number, span = 1): string {
            const spanXml = span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''
            return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${spanXml}</w:tcPr>${content}</w:tc>`
        }

        function row(line: TableLine | null, cells: string[], bold: boolean): string {
            if (line?.subhead) {
                const content = para(runs(line.cells[0]?.text ?? '', { bold: true, size }), {
                    ...keep,
                    before: twips(em * 0.3),
                    after: twips(em * 0.1)
                })
                return `<w:tr>${cell(content, contentTwips, layout.count)}</w:tr>`
            }
            const tcs = cells.map((value, i) => {
                const content = para(
                    runs(value, { bold: bold || Boolean(line?.cells[i]?.bold), size }),
                    {
                        ...keep,
                        align: layout.aligns[i] ?? 'left',
                        after: twips(em * 0.1)
                    }
                )
                return cell(content, widths[i] ?? 0)
            })
            return `<w:tr>${tcs.join('')}</w:tr>`
        }

        const rows: string[] = []
        if (layout.header) rows.push(row(null, layout.header, true))
        layout.lines.forEach(line =>
            rows.push(
                row(
                    line,
                    line.cells.map(c => c.text),
                    false
                )
            )
        )
        const borders = `<w:tblBorders><w:insideH w:val="single" w:sz="4" w:space="0" w:color="${HAIRLINE}"/></w:tblBorders>`
        push(
            `<w:tbl><w:tblPr><w:tblW w:w="${contentTwips}" w:type="dxa"/>${borders}<w:tblLook w:val="04A0"/></w:tblPr>${grid}${rows.join('')}</w:tbl>`
        )
        push(para('', { after: 0 }))
    }

    function sectionBody(sec: Section): void {
        const keep: ParaStyle = sec.keepTogether ? { keepLines: true } : {}
        if (sec.type === 'summary') {
            richParas(sec.text, halfPoints(em * 0.95), keep)
            return
        }
        if (sec.type === 'skills') {
            const items = splitList(sec.skills)
            if (items.length) {
                push(
                    para(runs(items.join(', '), { size: halfPoints(em * 0.92) }), {
                        ...keep,
                        after: 0
                    })
                )
            }
            return
        }
        if (sec.type === 'interests') {
            const items = splitList(sec.skills)
            if (items.length) {
                push(
                    para(runs(items.join(' · '), { size: halfPoints(em * 0.92) }), {
                        ...keep,
                        after: 0
                    })
                )
            }
            return
        }
        if (sec.type === 'matrix') {
            matrix(sec)
            return
        }
        if (sec.type === 'languages') {
            languages(sec)
            return
        }
        if (hasEntries(sec)) entries(sec)
    }

    resume.sections
        .filter(sec => sec.visible)
        .forEach((sec, i) => {
            heading(sec, i === 0)
            sectionBody(sec)
        })

    const sectPr =
        `<w:sectPr><w:pgSz w:w="${twips(page.w)}" w:h="${twips(page.h)}"/>` +
        `<w:pgMar w:top="${twips(margin.y)}" w:right="${twips(margin.x)}" w:bottom="${twips(margin.y)}" w:left="${twips(margin.x)}" w:header="708" w:footer="708" w:gutter="0"/>` +
        '</w:sectPr>'

    const document =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:body>${body.join('')}${sectPr}</w:body></w:document>`

    const styles = stylesXml(fonts, bodySize, s.lang || 'en')
    const documentRels =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<Relationships xmlns="${PKG_REL_TYPE}">` +
        `<Relationship Id="rIdStyles" Type="${REL_TYPE}/styles" Target="styles.xml"/>` +
        `<Relationship Id="rIdNumbering" Type="${REL_TYPE}/numbering" Target="numbering.xml"/>` +
        rels
            .map(
                rel =>
                    `<Relationship Id="${rel.id}" Type="${REL_TYPE}/hyperlink" Target="${esc(rel.target)}" TargetMode="External"/>`
            )
            .join('') +
        '</Relationships>'

    return writeZip([
        { name: '[Content_Types].xml', data: contentTypesXml() },
        { name: '_rels/.rels', data: packageRelsXml() },
        { name: 'word/document.xml', data: document },
        { name: 'word/styles.xml', data: styles },
        { name: 'word/numbering.xml', data: numberingXml() },
        { name: 'word/_rels/document.xml.rels', data: documentRels }
    ])
}

function contentTypesXml(): string {
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<Types xmlns="${CT_NS}">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
        '</Types>'
    )
}

function packageRelsXml(): string {
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<Relationships xmlns="${PKG_REL_TYPE}">` +
        `<Relationship Id="rId1" Type="${REL_TYPE}/officeDocument" Target="word/document.xml"/>` +
        '</Relationships>'
    )
}

function stylesXml(fonts: { head: string; body: string }, bodySize: number, lang: string): string {
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<w:styles xmlns:w="${W_NS}">` +
        '<w:docDefaults><w:rPrDefault><w:rPr>' +
        `<w:rFonts w:ascii="${fonts.body}" w:hAnsi="${fonts.body}" w:cs="${fonts.body}"/>` +
        `<w:sz w:val="${bodySize}"/><w:szCs w:val="${bodySize}"/><w:lang w:val="${esc(lang)}"/>` +
        '</w:rPr></w:rPrDefault>' +
        '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
        '</w:docDefaults>' +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>' +
        `<w:rPr><w:rFonts w:ascii="${fonts.head}" w:hAnsi="${fonts.head}"/><w:b/></w:rPr></w:style>` +
        '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>' +
        `<w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="${fonts.head}" w:hAnsi="${fonts.head}"/><w:b/></w:rPr></w:style>` +
        '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:u w:val="single"/></w:rPr></w:style>' +
        '</w:styles>'
    )
}

function numberingXml(): string {
    const bullets = ['•', '◦', '▪']
    function level(i: number, fmt: string, textValue: string): string {
        const left = 360 + i * 360
        return (
            `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${textValue}"/><w:lvlJc w:val="left"/>` +
            `<w:pPr><w:ind w:left="${left}" w:hanging="260"/></w:pPr></w:lvl>`
        )
    }
    const bullet = bullets.map((b, i) => level(i, 'bullet', b)).join('')
    const decimal = [0, 1, 2].map(i => level(i, 'decimal', `%${i + 1}.`)).join('')
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        `<w:numbering xmlns:w="${W_NS}">` +
        `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${bullet}</w:abstractNum>` +
        `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${decimal}</w:abstractNum>` +
        `<w:num w:numId="${BULLET_NUM}"><w:abstractNumId w:val="0"/></w:num>` +
        `<w:num w:numId="${DECIMAL_NUM}"><w:abstractNumId w:val="1"/></w:num>` +
        '</w:numbering>'
    )
}
