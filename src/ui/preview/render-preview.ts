import { FONTS, SIZES, spacingScale } from '@/core/constants'
import { styleOf } from '@/core/style'
import type { PaintKey, Style } from '@/core/style'
import { byId, el } from '@/ui/dom/el'
import { geometryOf } from '@/pdf/page'
import { inSidebar } from '@/shared/columns'
import { safeHref, toInlineHtml, toRichHtml } from '@/shared/sanitize'
import { flatValues, listValueText, tableLayout, tableMode } from '@/core/table'
import type {
    CellAlign,
    DetailEntry,
    LanguageEntry,
    MatrixRow,
    MatrixSection,
    Resume,
    Section,
    Settings,
    TagSection
} from '@/core/types'
import { type EditTarget, editSpan, editable } from './editable'
import { measureFit } from './measure-fit'
import { t } from '@/i18n/locale'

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

const INK = '#1a1a1a'
const HAIRLINE = '#c4cbd3'
/** Font-size multipliers the stylesheet applies, needed to convert a base-em gap to a local one. */
const CONTACT_SCALE = 0.82
const MATRIX_SCALE = 0.92
const PX_PER_PT = 96 / 72

/**
 * @name paperWidth
 * @description The page's real width in CSS pixels, the width every sheet is typeset at
 * before it is scaled to the room it is shown in.
 * @example
 * const scale = card.clientWidth / paperWidth(resume.settings)
 */
export function paperWidth(settings: Settings): number {
    return geometryOf(settings).w * PX_PER_PT
}

/**
 * Publishes the style tokens as custom properties, so the stylesheet reads the same
 * numbers the PDF writer does instead of repeating them per template.
 */
function applyStyleTokens(sheet: HTMLElement, style: Style, sp: number): void {
    const paints: Record<PaintKey, string> = {
        accent: 'var(--r-accent)',
        ink: INK,
        hairline: HAIRLINE
    }

    function set(name: string, value: string | number): void {
        sheet.style.setProperty(name, String(value))
    }

    set('--r-name-scale', style.nameScale)
    set('--r-name-color', style.nameAccent ? paints.accent : INK)
    set('--r-title-gap', style.titleGap)
    set('--r-title-color', style.titleMuted ? '#444' : INK)
    set('--r-title-weight', style.titleStrong ? 700 : 400)
    set('--r-title-font', style.titleStrong ? 'var(--r-head)' : 'var(--r-body)')
    set('--r-contact-scale', CONTACT_SCALE)
    set('--r-contact-gap', style.contactGap)
    set('--r-contact-color', style.contactInk ? INK : '#555')
    set('--r-header-split', style.headerSplit)
    set('--r-aside-width', style.headerAsideWidth)
    set('--r-header-rule-weight', style.headerRule === 'none' ? 0 : style.headerRuleWeight)
    set(
        '--r-header-rule-color',
        style.headerRule === 'none' ? 'transparent' : paints[style.headerRule]
    )
    set('--r-header-rule-gap', style.headerRuleGap * (style.headerRuleSpaced ? sp : 1))
    set('--r-heading-scale', style.headingScale)
    set('--r-heading-tracking', style.headingTracking)
    set('--r-heading-weight', style.headingBold ? 700 : 400)
    set('--r-heading-after', style.headingAfter)
    set('--r-heading-color', style.headingAccent ? paints.accent : INK)
    set('--r-rule-gap', style.ruleGap)
    set('--r-rule-weight', style.ruleWeight)
    set('--r-rule-color', paints[style.ruleColor])
    set('--r-section-gap', style.sectionGap)
    set('--r-entry-gap', style.entryGap)
    set('--r-desc-scale', style.descScale)
    set('--r-desc-gap', style.descGap)
    set('--r-link-color', style.linkAccent ? paints.accent : INK)
    set(
        '--r-chip-fill',
        style.chipFill === 'white' ? '#fff' : 'color-mix(in srgb, var(--r-accent) 7%, #fff)'
    )
    set('--r-hairline', paints.hairline)
    set('--r-matrix-scale', MATRIX_SCALE)
    set('--r-matrix-gap', style.matrixGap)
    set('--r-matrix-row-gap', style.matrixRowGap)

    sheet.setAttribute('data-layout', style.layout)
    sheet.setAttribute('data-entry-layout', style.entryLayout)
    sheet.setAttribute('data-head-align', style.headAlign)
    sheet.setAttribute('data-contacts', style.contacts)
}

function splitList(raw: string, separator: string | RegExp): string[] {
    return raw
        .split(separator)
        .map(x => x.trim())
        .filter(Boolean)
}

/** Renders the parts that have a value, separated the way the PDF joins them. */
function joinNodes(separator: string, parts: (Node | null)[]): Node[] {
    const out: Node[] = []
    parts.forEach(part => {
        if (!part) return
        if (out.length) out.push(document.createTextNode(separator))
        out.push(part)
    })
    return out
}

type DetailField = 'role' | 'org' | 'loc' | 'start' | 'end'

function entryNode(entry: DetailEntry, style: Style): HTMLElement {
    const href = safeHref(entry.link ?? '')

    function part(label: string, key: DetailField): HTMLSpanElement | null {
        if (!entry[key]) return null
        return editSpan(entry[key], {
            label,
            get: () => entry[key],
            set: value => {
                entry[key] = value
            }
        })
    }

    function roleNode(tag: 'strong' | 'em' | 'span'): HTMLElement {
        return editable(el(tag, { html: toInlineHtml(entry.role || 'Untitled') }), {
            label: t('editor.target.role'),
            get: () => entry.role,
            set: value => {
                entry.role = value
            }
        })
    }

    const dates = joinNodes(' — ', [
        part(t('editor.target.start'), 'start'),
        part(t('editor.target.end'), 'end')
    ])
    const sub = joinNodes(' · ', [
        part(t('editor.target.org'), 'org'),
        part(t('editor.target.location'), 'loc')
    ])

    const link = href
        ? el('div', { class: 'r-link' }, [
              editable(el('a', { href, text: (entry.link ?? '').replace(/^https?:\/\//, '') }), {
                  label: t('editor.target.link'),
                  reflow: true,
                  get: () => entry.link ?? '',
                  set: value => {
                      entry.link = value
                  }
              })
          ])
        : null

    const desc = entry.desc
        ? editable(el('div', { class: 'r-desc', html: toRichHtml(entry.desc) }), {
              label: t('editor.target.description'),
              rich: true,
              get: () => entry.desc,
              set: value => {
                  entry.desc = value
              }
          })
        : null

    if (style.entryLayout !== 'role-first') {
        const org = part('the organisation', 'org')
        const loc = part('the location', 'loc')

        if (style.entryLayout === 'compact') {
            return el('div', { class: 'r-entry' }, [
                el('div', { class: 'r-entry-head' }, [
                    el('span', { class: 'r-org-line' }, [
                        org ? el('strong', null, [org]) : roleNode('strong'),
                        loc
                            ? el('span', { class: 'r-loc' }, [document.createTextNode('| '), loc])
                            : null
                    ]),
                    dates.length ? el('span', { class: 'r-dates' }, dates) : null
                ]),
                org ? el('div', { class: 'r-role' }, [roleNode('span')]) : null,
                link,
                desc
            ])
        }

        return el('div', { class: 'r-entry' }, [
            el('div', { class: 'r-entry-head' }, [
                org ? el('strong', null, [org]) : roleNode('strong'),
                loc ? el('span', { class: 'r-dates' }, [loc]) : null
            ]),
            org || dates.length
                ? el('div', { class: 'r-entry-head r-entry-sub' }, [
                      org ? roleNode('em') : el('em'),
                      dates.length ? el('span', { class: 'r-dates' }, dates) : null
                  ])
                : null,
            link,
            desc
        ])
    }

    return el('div', { class: 'r-entry' }, [
        el('div', { class: 'r-entry-head' }, [
            roleNode('strong'),
            dates.length ? el('span', { class: 'r-dates' }, dates) : null
        ]),
        sub.length ? el('div', { class: 'r-sub' }, sub) : null,
        link,
        desc
    ])
}

/** A single comma-separated item, edited by position in the raw list. */
function tagTarget(sec: TagSection, index: number): EditTarget {
    return {
        label: t('editor.target.item'),
        get: () => splitList(sec.skills, ',')[index] ?? '',
        set: value => {
            const items = splitList(sec.skills, ',')
            const typed = value.trim()
            if (typed) items[index] = typed
            else items.splice(index, 1)
            sec.skills = items.join(', ')
        }
    }
}

function alignClass(base: string, align: CellAlign): string {
    return align === 'right' ? `${base} r-align-right` : base
}

function cellTarget(row: MatrixRow, index: number): EditTarget {
    return {
        label: t('editor.target.cell'),
        get: () => row.cells[index] ?? '',
        set: value => {
            row.cells[index] = value
        }
    }
}

function labelTarget(row: MatrixRow): EditTarget {
    return {
        label: t('editor.target.rowLabel'),
        get: () => row.cells[0] ?? '',
        set: value => {
            row.cells[0] = value
        }
    }
}

function valuesTarget(row: MatrixRow): EditTarget {
    return {
        label: t('editor.target.rowValues'),
        get: () => listValueText(row.cells[1] ?? ''),
        set: value => {
            row.cells[1] = splitList(value, /[,·]/).join(', ')
        }
    }
}

function subheadTarget(row: MatrixRow): EditTarget {
    return {
        label: t('editor.target.subheading'),
        get: () => row.cells[0] ?? '',
        set: value => {
            row.cells[0] = value
        }
    }
}

/** A flattened table row's values, each cell editable in place, headers as plain prefixes. */
function flatValueNodes(sec: MatrixSection, row: MatrixRow): Node[] {
    return joinNodes(
        ' · ',
        flatValues(sec, row).map(value => {
            const cell = editSpan(value.text, cellTarget(row, value.index))
            return value.label
                ? el('span', {}, [document.createTextNode(`${value.label}: `), cell])
                : cell
        })
    )
}

/** Renders a matrix section from the shared resolver, in either its list or table mode. */
function matrixNode(sec: MatrixSection, flatten: boolean): HTMLElement {
    const layout = tableLayout(sec, { flatten })
    const flattened = flatten && tableMode(sec) === 'table'
    if (!layout.lines.length)
        return el('p', { class: 'r-empty', text: t('editor.preview.emptyRow') })

    const tracks = layout.weights.map(weight => `minmax(0, ${weight}fr)`).join(' ')
    const grid =
        layout.mode === 'table'
            ? el('div', {
                  class: 'r-matrix',
                  'data-mode': 'table',
                  style: `grid-template-columns: ${tracks}`
              })
            : el('div', { class: 'r-matrix' })

    ;(layout.header ?? []).forEach((label, i) => {
        grid.appendChild(
            el('strong', {
                class: alignClass('r-matrix-head', layout.aligns[i] ?? 'left'),
                html: toInlineHtml(label)
            })
        )
    })

    layout.lines.forEach(line => {
        if (line.subhead) {
            grid.appendChild(
                editable(
                    el('strong', {
                        class: 'r-matrix-subhead',
                        html: toInlineHtml(line.cells[0]?.text)
                    }),
                    subheadTarget(line.row)
                )
            )
            return
        }

        if (flattened) {
            grid.appendChild(
                editable(
                    el('strong', {
                        class: 'r-matrix-label',
                        html: toInlineHtml(line.cells[0]?.text)
                    }),
                    cellTarget(line.row, 0)
                )
            )
            grid.appendChild(
                el('span', { class: 'r-matrix-values' }, flatValueNodes(sec, line.row))
            )
            return
        }

        if (layout.mode === 'list') {
            grid.appendChild(
                editable(
                    el('strong', {
                        class: 'r-matrix-label',
                        html: toInlineHtml(line.cells[0]?.text)
                    }),
                    labelTarget(line.row)
                )
            )
            grid.appendChild(
                el('span', { class: 'r-matrix-values' }, [
                    editSpan(line.cells[1]?.text ?? '', valuesTarget(line.row))
                ])
            )
            return
        }

        line.cells.forEach((cell, i) => {
            grid.appendChild(
                editable(
                    el('span', {
                        class: alignClass('r-matrix-cell', cell.align),
                        html: toInlineHtml(cell.text)
                    }),
                    cellTarget(line.row, i)
                )
            )
        })
    })

    return grid
}

function langParts(entry: LanguageEntry): Node[] {
    return joinNodes(' — ', [
        editSpan(entry.lang, {
            label: t('editor.target.language'),
            get: () => entry.lang,
            set: value => {
                entry.lang = value
            }
        }),
        entry.level
            ? editSpan(entry.level, {
                  label: t('editor.target.level'),
                  get: () => entry.level,
                  set: value => {
                      entry.level = value
                  }
              })
            : null
    ])
}

function sectionNode(sec: Section, state: Resume): HTMLElement {
    const body = el('div', { class: 'r-sec-body' })
    const style = styleOf(state.settings.template)

    if (sec.type === 'summary') {
        body.appendChild(
            editable(el('div', { class: 'r-summary', html: toRichHtml(sec.text) }), {
                label: t('editor.target.summary'),
                rich: true,
                get: () => sec.text,
                set: value => {
                    sec.text = value
                }
            })
        )
    } else if (sec.type === 'skills') {
        const items = splitList(sec.skills, ',')
        if (items.length) {
            if (style.typesetTags) {
                body.appendChild(
                    el(
                        'p',
                        { class: 'r-inline-list' },
                        joinNodes(
                            ', ',
                            items.map((skill, i) => editSpan(skill, tagTarget(sec, i)))
                        )
                    )
                )
            } else {
                body.appendChild(
                    el(
                        'ul',
                        { class: 'r-skills' },
                        items.map((skill, i) =>
                            editable(el('li', { html: toInlineHtml(skill) }), tagTarget(sec, i))
                        )
                    )
                )
            }
        } else {
            body.appendChild(el('p', { class: 'r-empty', text: t('editor.preview.emptySkills') }))
        }
    } else if (sec.type === 'interests') {
        const bits = splitList(sec.skills, ',')
        body.appendChild(
            bits.length
                ? el(
                      'p',
                      { class: 'r-inline-list' },
                      joinNodes(
                          ' · ',
                          bits.map((bit, i) => editSpan(bit, tagTarget(sec, i)))
                      )
                  )
                : el('p', { class: 'r-empty', text: t('editor.preview.emptyItems') })
        )
    } else if (sec.type === 'matrix') {
        body.appendChild(matrixNode(sec, style.flattenTables))
    } else if (sec.type === 'languages') {
        const langs = sec.entries.filter(x => x.lang)
        if (!langs.length) {
            body.appendChild(el('p', { class: 'r-empty', text: t('editor.preview.emptyLanguage') }))
        }
        langs.forEach(entry => {
            if (style.typesetTags) {
                body.appendChild(el('p', { class: 'r-inline-list' }, langParts(entry)))
                return
            }
            body.appendChild(
                el('div', { class: 'r-lang' }, [
                    editable(el('strong', { html: toInlineHtml(entry.lang) }), {
                        label: t('editor.target.language'),
                        get: () => entry.lang,
                        set: value => {
                            entry.lang = value
                        }
                    }),
                    entry.level
                        ? editable(el('em', { html: toInlineHtml(entry.level) }), {
                              label: t('editor.target.level'),
                              get: () => entry.level,
                              set: value => {
                                  entry.level = value
                              }
                          })
                        : null
                ])
            )
        })
    } else {
        const entries = sec.entries.filter(entry => !entry.hidden)
        if (!entries.length) {
            body.appendChild(el('p', { class: 'r-empty', text: t('editor.preview.emptyEntry') }))
        }
        entries.forEach(entry => body.appendChild(entryNode(entry, style)))
    }

    const heading = editable(el('h3', { html: toInlineHtml(sec.title) || ' ' }), {
        label: t('editor.target.sectionTitle'),
        get: () => sec.title,
        set: value => {
            sec.title = value
        }
    })

    const flow = [sec.pageBreak ? 'r-break-before' : '', sec.keepTogether ? 'r-keep' : '']
    const marker = sec.pageBreak
        ? el('div', { class: 'r-break-marker', 'aria-hidden': 'true' }, [
              el('span', { text: t('editor.preview.newPage') })
          ])
        : null
    return el('section', { class: ['r-section', ...flow].filter(Boolean).join(' ') }, [
        marker,
        heading,
        body
    ])
}

/** Typesets a resume into any `.sheet` element — the live preview, a share page, or a thumbnail. */
export function renderSheet(sheet: HTMLElement, state: Resume): void {
    const s = state.settings
    const style = styleOf(s.template)
    const fonts = FONTS[s.font] || FONTS.serif
    const geo = geometryOf(s)

    const sp = spacingScale(s.spacing)
    sheet.style.setProperty('--r-accent', s.accent)
    sheet.style.setProperty('--r-head', fonts.head)
    sheet.style.setProperty('--r-body', fonts.body)
    sheet.style.setProperty('--fs', String(SIZES[s.size] || 1))
    sheet.style.setProperty('--sp', String(sp))
    applyStyleTokens(sheet, style, sp)
    // Percentage padding resolves against width, so both axes divide by the page width.
    sheet.style.setProperty('--pad-x', `${(geo.ml / geo.w) * 100}%`)
    sheet.style.setProperty('--pad-y', `${(geo.mt / geo.w) * 100}%`)
    sheet.style.setProperty('--page-ratio', `${geo.w} / ${geo.h}`)
    sheet.style.setProperty('--paper-w', `${paperWidth(s)}px`)
    sheet.setAttribute('data-template', s.template || 'classic')
    sheet.setAttribute('lang', s.lang || 'en')

    sheet.innerHTML = ''
    const p = state.personal

    const header = el('header', { class: 'r-header' })
    const headText = el('div', { class: 'r-head-text' })
    headText.appendChild(
        editable(el('h2', { class: 'r-name', html: toInlineHtml(p.name || 'Your Name') }), {
            label: t('editor.target.name'),
            get: () => p.name,
            set: value => {
                p.name = value
            }
        })
    )
    if (p.title) {
        headText.appendChild(
            editable(el('p', { class: 'r-title', html: toInlineHtml(p.title) }), {
                label: t('editor.target.jobTitle'),
                get: () => p.title,
                set: value => {
                    p.title = value
                }
            })
        )
    }
    header.appendChild(headText)

    const contactBits = p.contacts.filter(c => c.value)
    const contact = contactBits.length
        ? el(
              'div',
              { class: 'r-contact' },
              contactBits.map(c => {
                  const label = c.label.trim()
                  const value = editSpan(c.value, {
                      label: label.toLowerCase() || t('editor.target.field'),
                      get: () => c.value,
                      set: next => {
                          c.value = next
                      }
                  })
                  return STANDARD_LABELS.has(label.toLowerCase())
                      ? el('span', null, [value])
                      : el('span', null, [el('span', { text: `${label}: ` }), value])
              })
          )
        : null

    const visible = state.sections.filter(sec => sec.visible)

    if (style.layout === 'sidebar') {
        sheet.appendChild(header)
        const side = el('aside', { class: 'r-side' })
        const main = el('div', { class: 'r-main' })

        if (p.photo) {
            side.appendChild(
                el('img', {
                    class: 'r-photo',
                    src: p.photo,
                    alt: t('editor.preview.photoOf', { name: p.name || t('editor.preview.you') })
                })
            )
        }
        if (contact) {
            const contactSection = el('section', { class: 'r-section' }, [
                el('h3', { text: 'Contact' })
            ])
            contact.style.flexDirection = 'column'
            contact.style.gap = '.35em'
            contact.style.marginTop = '0'
            contactSection.appendChild(contact)
            side.appendChild(contactSection)
        }

        visible.forEach(sec => {
            ;(inSidebar(sec) ? side : main).appendChild(sectionNode(sec, state))
        })
        sheet.appendChild(el('div', { class: 'r-cols' }, [side, main]))
    } else if (style.contacts === 'aside') {
        if (contact) header.appendChild(contact)
        sheet.appendChild(header)
        visible.forEach(sec => sheet.appendChild(sectionNode(sec, state)))
    } else {
        if (contact) headText.appendChild(contact)
        if (p.photo && style.photo) {
            header.classList.add('has-photo')
            header.dataset.photo = state.settings.photoPos ?? 'right'
            header.appendChild(
                el('img', {
                    class: 'r-photo',
                    src: p.photo,
                    alt: t('editor.preview.photoOf', { name: p.name || t('editor.preview.you') })
                })
            )
        }
        sheet.appendChild(header)
        visible.forEach(sec => sheet.appendChild(sectionNode(sec, state)))
    }
}

export function renderPreview(state: Resume): void {
    renderSheet(byId('sheet'), state)
    measureFit(state)
}
