import markUrl from '@/assets/brand/mark-72.png'
import { ACCENTS, TEMPLATES } from '@/core/constants'
import { el } from '@/ui/dom/el'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { IC, icon, type IconName } from '@/ui/dom/icons'
import { SEGMENTS, buildSegment } from '@/ui/dom/segment'
import { swatchButton } from '@/ui/dom/swatch'
import { templateOption } from '@/ui/dom/template-option'
import type { FontKey, TemplateKey } from '@/core/types'

/** What the mock's live controls do to the hero's sheet. */
export type MockActions = {
    template: (key: TemplateKey) => void
    accent: (color: string) => void
    font: (key: FontKey) => void
}

type Copy = string | { key: MessageKey }

type NavRow = {
    label: MessageKey
    glyph: IconName
    count?: string
    active?: boolean
}

type Tool = {
    key: string
    label: MessageKey
    glyph: IconName
    /** Present on the three tools that are live rather than scenery. */
    pop?: (actions: MockActions) => HTMLElement
}

const NAV_ROWS: NavRow[] = [
    { label: 'landing.mock.personal', glyph: 'user', active: true },
    { label: 'landing.demo.profileHeading', glyph: 'text', count: '•' },
    { label: 'landing.demo.experienceHeading', glyph: 'work', count: '2' },
    { label: 'landing.mock.education', glyph: 'cap', count: '1' },
    { label: 'landing.demo.skillsHeading', glyph: 'spark', count: '6' },
    { label: 'landing.mock.languages', glyph: 'globe', count: '2' }
]

const TOOLS: Tool[] = [
    { key: 'template', label: 'landing.mock.template', glyph: 'template', pop: templatePop },
    { key: 'accent', label: 'landing.mock.accent', glyph: 'palette', pop: accentPop },
    { key: 'font', label: 'landing.mock.typeface', glyph: 'type', pop: fontPop },
    { key: 'size', label: 'landing.mock.textSize', glyph: 'textSize' },
    { key: 'spacing', label: 'landing.mock.density', glyph: 'density' },
    { key: 'margin', label: 'landing.mock.margins', glyph: 'margins' },
    { key: 'pageSize', label: 'landing.mock.pageSize', glyph: 'page' }
]

/** The app bar's own glyphs live in `app.html`'s static markup rather than in `IC`. */
const BAR = {
    undo: '<path fill-rule="evenodd" clip-rule="evenodd" d="M7.53 3.47C7.82 3.76 7.82 4.24 7.53 4.53L5.81 6.25L15.04 6.25C15.94 6.25 16.67 6.25 17.26 6.3C17.86 6.36 18.39 6.47 18.88 6.75C19.45 7.08 19.92 7.55 20.25 8.12C20.53 8.61 20.64 9.14 20.7 9.74C20.75 10.33 20.75 11.06 20.75 11.96V12.04C20.75 12.94 20.75 13.67 20.7 14.26C20.64 14.86 20.53 15.39 20.25 15.88C19.92 16.45 19.45 16.92 18.88 17.25C18.39 17.53 17.86 17.64 17.26 17.7C16.67 17.75 15.94 17.75 15.04 17.75H8C7.59 17.75 7.25 17.41 7.25 17C7.25 16.59 7.59 16.25 8 16.25H15C15.95 16.25 16.61 16.25 17.12 16.2C17.62 16.16 17.91 16.07 18.13 15.95C18.47 15.75 18.75 15.47 18.95 15.13C19.07 14.91 19.16 14.62 19.2 14.12C19.25 13.61 19.25 12.95 19.25 12C19.25 11.05 19.25 10.39 19.2 9.88C19.16 9.38 19.07 9.09 18.95 8.87C18.75 8.53 18.47 8.25 18.13 8.05C17.91 7.93 17.62 7.84 17.12 7.8C16.61 7.75 15.95 7.75 15 7.75H5.81L7.53 9.47C7.82 9.76 7.82 10.24 7.53 10.53C7.24 10.82 6.76 10.82 6.47 10.53L3.47 7.53C3.18 7.24 3.18 6.76 3.47 6.47L6.47 3.47C6.76 3.18 7.24 3.18 7.53 3.47Z" fill="currentColor"/>',
    redo: '<path fill-rule="evenodd" clip-rule="evenodd" d="M16.47 3.47C16.76 3.18 17.24 3.18 17.53 3.47L20.53 6.47C20.82 6.76 20.82 7.24 20.53 7.53L17.53 10.53C17.24 10.82 16.76 10.82 16.47 10.53C16.18 10.24 16.18 9.76 16.47 9.47L18.19 7.75H9C8.05 7.75 7.39 7.75 6.88 7.8C6.38 7.84 6.09 7.93 5.88 8.05C5.53 8.25 5.25 8.53 5.05 8.87C4.93 9.09 4.84 9.38 4.8 9.88C4.75 10.39 4.75 11.05 4.75 12C4.75 12.95 4.75 13.61 4.8 14.12C4.84 14.62 4.93 14.91 5.05 15.13C5.25 15.47 5.53 15.75 5.88 15.95C6.09 16.07 6.38 16.16 6.88 16.2C7.39 16.25 8.05 16.25 9 16.25H16C16.41 16.25 16.75 16.59 16.75 17C16.75 17.41 16.41 17.75 16 17.75H8.96C8.06 17.75 7.33 17.75 6.74 17.7C6.14 17.64 5.61 17.53 5.13 17.25C4.55 16.92 4.08 16.45 3.75 15.88C3.47 15.39 3.36 14.86 3.3 14.26C3.25 13.67 3.25 12.94 3.25 12.04V11.96C3.25 11.06 3.25 10.33 3.3 9.74C3.36 9.14 3.47 8.61 3.75 8.12C4.08 7.55 4.55 7.08 5.13 6.75C5.61 6.47 6.14 6.36 6.74 6.3C7.33 6.25 8.06 6.25 8.96 6.25L18.19 6.25L16.47 4.53C16.18 4.24 16.18 3.76 16.47 3.47Z" fill="currentColor"/>',
    library:
        '<path d="M21 7V17C21 20 19.5 22 16 22H8C4.5 22 3 20 3 17V7C3 4 4.5 2 8 2H16C19.5 2 21 4 21 7Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M15.5 2V9.86C15.5 10.3 14.98 10.52 14.66 10.23L12.34 8.09C12.15 7.91 11.85 7.91 11.66 8.09L9.34 10.23C9.02 10.52 8.5 10.3 8.5 9.86V2H15.5Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.25 14H17.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 18H17.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    theme: '<path fill-rule="evenodd" clip-rule="evenodd" d="M11.02 2.8C6.37 3.29 2.75 7.22 2.75 12C2.75 17.11 6.89 21.25 12 21.25C16.78 21.25 20.71 17.63 21.2 12.98C19.87 14.67 17.81 15.75 15.5 15.75C11.5 15.75 8.25 12.5 8.25 8.5C8.25 6.19 9.33 4.13 11.02 2.8ZM1.25 12C1.25 6.06 6.06 1.25 12 1.25C12.72 1.25 13.08 1.82 13.14 2.28C13.2 2.71 13.03 3.27 12.53 3.57C10.86 4.58 9.75 6.41 9.75 8.5C9.75 11.68 12.32 14.25 15.5 14.25C17.59 14.25 19.42 13.14 20.43 11.47C20.73 10.97 21.29 10.8 21.72 10.86C22.18 10.92 22.75 11.28 22.75 12C22.75 17.94 17.94 22.75 12 22.75C6.06 22.75 1.25 17.94 1.25 12Z" fill="currentColor"/>',
    download:
        '<path fill-rule="evenodd" clip-rule="evenodd" d="M12 1.25C12.41 1.25 12.75 1.59 12.75 2V12.97L14.43 11.01C14.7 10.7 15.17 10.66 15.49 10.93C15.8 11.2 15.84 11.67 15.57 11.99L12.57 15.49C12.43 15.65 12.22 15.75 12 15.75C11.78 15.75 11.57 15.65 11.43 15.49L8.43 11.99C8.16 11.67 8.2 11.2 8.51 10.93C8.83 10.66 9.3 10.7 9.57 11.01L11.25 12.97V2C11.25 1.59 11.59 1.25 12 1.25ZM7 8.25C7.41 8.25 7.75 8.58 7.75 9C7.75 9.41 7.42 9.75 7 9.75C5.91 9.76 5.14 9.79 4.55 9.89C3.98 10 3.65 10.17 3.41 10.41C3.13 10.69 2.95 11.07 2.85 11.81C2.75 12.56 2.75 13.56 2.75 15V16C2.75 17.44 2.75 18.44 2.85 19.19C2.95 19.93 3.13 20.31 3.41 20.59C3.69 20.87 4.07 21.05 4.81 21.15C5.56 21.25 6.56 21.25 8 21.25H16C17.44 21.25 18.44 21.25 19.19 21.15C19.93 21.05 20.31 20.87 20.59 20.59C20.87 20.31 21.05 19.93 21.15 19.19C21.25 18.44 21.25 17.44 21.25 16V15C21.25 13.56 21.25 12.56 21.15 11.81C21.05 11.07 20.87 10.69 20.59 10.41C20.35 10.17 20.02 10 19.45 9.89C18.86 9.79 18.09 9.76 17 9.75C16.58 9.75 16.25 9.41 16.25 9C16.25 8.58 16.59 8.25 17 8.25C18.09 8.26 18.99 8.28 19.72 8.42C20.48 8.56 21.13 8.82 21.65 9.35C22.25 9.95 22.51 10.71 22.63 11.61C22.75 12.48 22.75 13.58 22.75 14.95V16.06C22.75 17.42 22.75 18.52 22.63 19.39C22.51 20.29 22.25 21.05 21.65 21.65C21.05 22.25 20.29 22.51 19.39 22.63C18.52 22.75 17.42 22.75 16.05 22.75H7.95C6.58 22.75 5.48 22.75 4.61 22.63C3.71 22.51 2.95 22.25 2.35 21.65C1.75 21.05 1.49 20.29 1.37 19.39C1.25 18.52 1.25 17.42 1.25 16.06V14.95C1.25 13.58 1.25 12.48 1.37 11.61C1.49 10.71 1.75 9.95 2.35 9.35C2.87 8.82 3.52 8.56 4.28 8.42C5.01 8.28 5.91 8.26 7 8.25Z" fill="currentColor"/>'
} as const

/** Text plus the `data-i18n` hook, so `startI18n` relabels the mock in place on a switch. */
function copy(value: Copy): { text: string; 'data-i18n'?: MessageKey } {
    if (typeof value === 'string') return { text: value }
    return { text: t(value.key), 'data-i18n': value.key }
}

function label(key: MessageKey): { text: string; 'data-i18n'?: MessageKey } {
    return copy({ key })
}

/** The chrome is scenery: divs rather than controls, so nothing in it takes the tab order. */
function fakeBtn(key: MessageKey | null, path: string | null, extra = ''): HTMLElement {
    return el('div', { class: `btn${extra ? ` ${extra}` : ''}` }, [
        path ? icon(path) : null,
        key ? el('span', label(key)) : null
    ])
}

function fakeIconBtn(glyph: IconName): HTMLElement {
    return el('div', { class: 'icon-btn' }, [icon(IC[glyph], glyph)])
}

function appbar(): HTMLElement {
    return el('div', { class: 'appbar', 'aria-hidden': 'true' }, [
        el('div', { class: 'am-brand' }, [
            el('img', {
                class: 'brand-mark',
                src: markUrl,
                alt: '',
                width: '26',
                height: '26'
            }),
            el('strong', { text: 'Papertrail' }),
            el('span', { class: 'brand-sep' }),
            el('div', { class: 'draft-switcher' }, [
                el('span', { class: 'draft-name', text: 'Frontend — Nova Labs' }),
                icon(IC.chev, 'chev')
            ])
        ]),
        el('div', { class: 'appbar-actions' }, [
            el('div', { class: 'appbar-group' }, [
                el('div', { class: 'btn-pair' }, [
                    fakeBtn(null, BAR.undo, 'icon-only'),
                    fakeBtn(null, BAR.redo, 'icon-only')
                ]),
                fakeBtn('landing.mock.drafts', BAR.library, 'ghost'),
                el('div', { class: 'btn ghost' }, [
                    icon(IC.plus, 'plus'),
                    el('span', label('landing.mock.new')),
                    icon(IC.chev, 'chev')
                ])
            ]),
            el('span', { class: 'appbar-sep' }),
            el('div', { class: 'appbar-group' }, [
                fakeBtn(null, BAR.theme, 'ghost icon-only'),
                fakeBtn(null, IC.printer, 'ghost icon-only'),
                fakeBtn('landing.mock.customize', IC.sliders, 'ghost')
            ]),
            fakeBtn('landing.mock.downloadPdf', BAR.download, 'primary')
        ]),
        el('div', { class: 'account' }, [el('span', { class: 'avatar', text: 'SV' })])
    ])
}

function navRow(row: NavRow): HTMLElement {
    return el('div', { class: `nav-item${row.active ? ' active' : ''}` }, [
        el('div', { class: 'nav-link' }, [
            el('span', { class: 'nav-icon' }, [icon(IC[row.glyph], row.glyph)]),
            el('span', { class: 'nav-label', ...label(row.label) }),
            row.count ? el('span', { class: 'nav-count', text: row.count }) : null
        ]),
        el('div', { class: 'icon-btn' }, [icon(IC.eye, 'eye')])
    ])
}

function sectionNav(): HTMLElement {
    return el('div', { class: 'section-nav', 'aria-hidden': 'true' }, [
        el('div', { class: 'nav-head' }, [
            el('span', label('landing.mock.sections')),
            el('span', { class: 'nav-toggle', ...label('landing.mock.collapseAll') })
        ]),
        el('div', { class: 'nav-list' }, NAV_ROWS.map(navRow)),
        el('div', { class: 'nav-foot' }, [
            el('div', { class: 'nav-add' }, [
                icon(IC.plus, 'plus'),
                el('span', label('landing.mock.addSection'))
            ])
        ])
    ])
}

function field(key: MessageKey, value: Copy): HTMLElement {
    return el('div', { class: 'field' }, [
        el('span', { class: 'field-label', ...label(key) }),
        el('div', { class: 'am-input', ...copy(value) })
    ])
}

function contactRow(key: MessageKey, value: string): HTMLElement {
    return el('div', { class: 'contact-row' }, [
        el('div', { class: 'am-input row-label', ...label(key) }),
        el('div', { class: 'am-input', text: value }),
        el('div', { class: 'row-actions' }, [fakeIconBtn('grip'), fakeIconBtn('trash')])
    ])
}

function cardHead(title: MessageKey): HTMLElement {
    return el('div', { class: 'card-head' }, [
        el('div', { class: 'drag-grip' }, [icon(IC.grip, 'grip')]),
        fakeIconBtn('chev'),
        el('div', { class: 'am-input card-title-input', ...label(title) }),
        fakeIconBtn('up'),
        fakeIconBtn('down'),
        fakeIconBtn('copy'),
        fakeIconBtn('eye'),
        fakeIconBtn('trash')
    ])
}

function richField(text: MessageKey): HTMLElement {
    return el('div', { class: 'field' }, [
        el('span', { class: 'field-label', ...label('landing.mock.text') }),
        el('div', { class: 'rich-toolbar' }, [
            el('span', { html: '<b>B</b>' }),
            el('span', { html: '<i>I</i>' }),
            el('span', { html: '<u>U</u>' }),
            el('span', { text: '•' }),
            el('span', { text: '1.' })
        ]),
        el('div', { class: 'rich-box', ...label(text) })
    ])
}

function editorPane(): HTMLElement {
    return el('div', { class: 'editor', 'aria-hidden': 'true' }, [
        el('div', { class: 'card' }, [
            el('div', { class: 'card-head' }, [
                el('div', { class: 'card-title-static', ...label('landing.mock.personal') })
            ]),
            el('div', { class: 'card-body' }, [
                field('landing.mock.fullName', 'Sam de Vries'),
                field('landing.mock.jobTitle', { key: 'landing.demo.role' }),
                el('div', { class: 'field' }, [
                    el('span', { class: 'field-label', ...label('landing.mock.contactFields') })
                ]),
                contactRow('landing.mock.email', 'sam@example.com'),
                contactRow('landing.mock.phone', '+31 6 1234 5678'),
                contactRow('landing.mock.location', 'Amsterdam, NL')
            ])
        ]),
        el('div', { class: 'card' }, [
            cardHead('landing.demo.profileHeading'),
            el('div', { class: 'card-body' }, [richField('landing.demo.profile')])
        ]),
        el('div', { class: 'card' }, [
            cardHead('landing.demo.experienceHeading'),
            el('div', { class: 'card-body' }, [
                el('div', { class: 'entry' }, [
                    el('div', { class: 'entry-toolbar' }, [
                        el('div', { class: 'drag-grip' }, [icon(IC.grip, 'grip')]),
                        fakeIconBtn('up'),
                        fakeIconBtn('down'),
                        fakeIconBtn('copy'),
                        fakeIconBtn('trash')
                    ]),
                    field('landing.mock.role', { key: 'landing.demo.seniorRole' }),
                    field('landing.mock.employer', 'Nova Labs')
                ])
            ])
        ])
    ])
}

/** Marks one button of a group as the chosen one, the way the editor's own controls do. */
function choose(group: HTMLElement[], picked: HTMLElement): void {
    group.forEach(button => button.setAttribute('aria-pressed', String(button === picked)))
}

function pop(key: MessageKey, body: HTMLElement): HTMLElement {
    const attrs = {
        class: 'tool-pop',
        role: 'dialog',
        'aria-label': t(key),
        'data-i18n-attr': `aria-label:${key}`
    }
    return el('div', attrs, [el('div', { class: 'tool-pop-title', ...label(key) }), body])
}

function templatePop(actions: MockActions): HTMLElement {
    const options: HTMLElement[] = []
    TEMPLATES.forEach(template => {
        const option = templateOption(template, () => {
            choose(options, option)
            actions.template(template.key)
        })
        option.setAttribute('aria-pressed', String(template.key === 'classic'))
        options.push(option)
    })
    return pop('landing.mock.template', el('div', { class: 'tpl-grid' }, options))
}

const DEMO_ACCENT = 4

function accentPop(actions: MockActions): HTMLElement {
    const swatches: HTMLElement[] = []
    ACCENTS.forEach((color, i) => {
        const swatch = swatchButton(color, () => {
            choose(swatches, swatch)
            actions.accent(color)
        })
        swatch.setAttribute('aria-pressed', String(i === DEMO_ACCENT))
        swatches.push(swatch)
    })
    return pop('landing.mock.accent', el('div', { class: 'swatches' }, swatches))
}

function fontPop(actions: MockActions): HTMLElement {
    const seg = buildSegment('font')
    const buttons = Array.from(seg.children) as HTMLElement[]
    SEGMENTS.font.options.forEach((option, i) => {
        const button = buttons[i]
        if (!button) return
        button.setAttribute('aria-pressed', String(option.value === 'serif'))
        button.addEventListener('click', () => {
            choose(buttons, button)
            actions.font(option.value as FontKey)
        })
    })
    return pop('landing.mock.typeface', seg)
}

function toolButton(tool: Tool, index: number, onClick?: () => void): HTMLElement {
    const inner = [
        icon(IC[tool.glyph], tool.glyph),
        el('span', { class: 'tool-label' }, [el('span', label(tool.label))]),
        tool.key === 'accent' ? el('span', { class: 'tool-dot' }) : null
    ]
    const button = onClick
        ? el(
              'button',
              {
                  type: 'button',
                  class: 'tool-btn',
                  'aria-haspopup': 'dialog',
                  'aria-expanded': 'false',
                  'aria-label': t(tool.label),
                  'data-i18n-attr': `aria-label:${tool.label}`,
                  onclick: onClick
              },
              inner
          )
        : el('div', { class: 'tool-btn', 'aria-hidden': 'true' }, inner)
    button.style.setProperty('--i', String(index))
    return button
}

function closeTools(rail: HTMLElement): void {
    rail.querySelectorAll<HTMLElement>('.tool.open').forEach(item => {
        item.classList.remove('open')
        item.querySelector('.tool-btn')?.setAttribute('aria-expanded', 'false')
    })
}

function toolRail(actions: MockActions): HTMLElement {
    const rail = el(
        'div',
        { class: 'tools-rail' },
        TOOLS.map((tool, i) => {
            const item = el('div', { class: `tool${i >= TOOLS.length - 3 ? ' tool-up' : ''}` })
            item.dataset.tool = tool.key
            if (!tool.pop) {
                item.appendChild(toolButton(tool, i))
                return item
            }
            item.classList.add('tool-live')
            const button = toolButton(tool, i, () => {
                const open = !item.classList.contains('open')
                closeTools(rail)
                item.classList.toggle('open', open)
                button.setAttribute('aria-expanded', String(open))
            })
            item.append(button, tool.pop(actions))
            return item
        })
    )
    rail.appendChild(
        el('div', { class: 'tool tool-spacer', 'aria-hidden': 'true' }, [
            el('div', { class: 'tool-btn' }, [
                icon(IC.sliders, 'sliders'),
                el('span', { class: 'tool-label' }, [el('span', label('landing.mock.allSettings'))])
            ])
        ])
    )
    return rail
}

/**
 * Dresses the hero's résumé sheet in the editor's own chrome — app bar, section
 * navigator, form column and stage rail — so the landing page shows the real thing.
 * Template, accent and typeface in the rail are live; the rest is scenery.
 */
export function mountAppMock(actions: MockActions): void {
    const mock = document.getElementById('appMock')
    const workspace = mock?.querySelector('.workspace')
    const stage = workspace?.querySelector('.stage')
    const tools = document.getElementById('mockTools')
    if (!mock || !workspace || !stage || !tools) return

    mock.insertBefore(appbar(), workspace)
    workspace.insertBefore(sectionNav(), stage)
    workspace.insertBefore(editorPane(), stage)
    tools.appendChild(toolRail(actions))
}
