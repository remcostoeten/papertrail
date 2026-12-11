import { getState, persist } from '@/app/store'
import { styleOf } from '@/core/style'
import { el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { animateCollapse } from '@/ui/dom/motion'
import { refreshPreview } from '@/app/refresh'
import { uid } from '@/shared/uid'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { hasEntries, isMatrixSection } from '@/core/types'
import { emptyCells } from '@/core/table'
import type { ColumnKey, Resume, Section } from '@/core/types'
import { dragGrip, dropTarget, move } from './dnd'
import { applyAndRefresh, fieldInput, richField } from './fields'
import { SECTION_PRESETS, buildSection } from './presets'
import { isCollapsed, toggleCollapsed } from './collapse'
import { renderNav } from './render-nav'
import { ENTRY_LABEL_KEYS, entryEditor, languageEditor } from './entry-editors'
import { columnManager, matrixEditor } from './table-editor'

const COLUMN_CHOICES: { value: ColumnKey; label: MessageKey }[] = [
    { value: 'auto', label: 'editor.section.placementAuto' },
    { value: 'main', label: 'editor.section.placementMain' },
    { value: 'side', label: 'editor.section.placementSide' }
]

/** Lets the author override which column a section lands in on two-column templates. */
function columnPicker(section: Section): HTMLDivElement {
    const current = section.column ?? 'auto'
    const seg = el(
        'div',
        { class: 'seg', role: 'group', 'aria-label': t('editor.section.placement') },
        COLUMN_CHOICES.map(choice =>
            el('button', {
                type: 'button',
                text: t(choice.label),
                'aria-pressed': String(choice.value === current),
                onclick: () => {
                    section.column = choice.value
                    applyAndRefresh()
                }
            })
        )
    )
    return el('div', { class: 'field' }, [el('label', { text: t('editor.section.column') }), seg])
}

/** Start-on-new-page and keep-together toggles; the PDF honours them, the preview marks them. */
function pageFlowPicker(section: Section): HTMLDivElement {
    const keepLabel = t(
        hasEntries(section) ? 'editor.section.keepEntries' : 'editor.section.keepPage'
    )
    const seg = el(
        'div',
        { class: 'seg', role: 'group', 'aria-label': t('editor.section.pageFlow') },
        [
            el('button', {
                type: 'button',
                text: t('editor.section.newPage'),
                'aria-pressed': String(Boolean(section.pageBreak)),
                onclick: () => {
                    section.pageBreak = section.pageBreak ? undefined : true
                    applyAndRefresh()
                }
            }),
            el('button', {
                type: 'button',
                text: keepLabel,
                'aria-pressed': String(Boolean(section.keepTogether)),
                onclick: () => {
                    section.keepTogether = section.keepTogether ? undefined : true
                    applyAndRefresh()
                }
            })
        ]
    )
    return el('div', { class: 'field' }, [
        el('label', { text: t('editor.section.pageFlow') }),
        seg,
        el('div', {
            class: 'hint',
            text: t(
                hasEntries(section)
                    ? 'editor.section.keepEntriesHint'
                    : 'editor.section.keepPageHint'
            )
        })
    ])
}

function duplicateSection(section: Section): Section {
    const copy = structuredClone(section)
    copy.id = uid()
    copy.title = `${section.title} copy`
    if (hasEntries(copy)) {
        for (const entry of copy.entries) entry.id = uid()
    }
    if (isMatrixSection(copy)) {
        for (const row of copy.rows) row.id = uid()
        for (const column of copy.columns) column.id = uid()
    }
    return copy
}

/**
 * The chevron that folds a section away. Collapsing is presentation only, so it mutates the
 * card in place rather than re-rendering the editor — a rebuilt node has no previous height
 * to animate from. The nav still needs its pass: its "Collapse all" label reads every
 * section's state.
 */
function collapseToggle(card: HTMLElement, body: HTMLElement, sectionId: string): HTMLElement {
    function label(): string {
        return t(isCollapsed(sectionId) ? 'editor.section.expand' : 'editor.section.collapse')
    }

    const button = iconBtn(IC.chev, label(), () => {
        animateCollapse(body, () => {
            toggleCollapsed(sectionId)
            const folded = isCollapsed(sectionId)
            card.classList.toggle('collapsed', folded)
            body.inert = folded
        })
        button.setAttribute('aria-label', label())
        button.setAttribute('data-tip', label())
        renderNav(getState())
    })
    return button
}
export function sectionCard(state: Resume, section: Section, index: number): HTMLDivElement {
    const folded = isCollapsed(section.id)
    const card = el('div', {
        class: `card${section.visible ? '' : ' hidden-section'}${folded ? ' collapsed' : ''}`,
        'data-nav-id': section.id,
        'data-motion-section-id': section.id
    })

    const body = el('div', { class: 'card-body' })
    body.inert = folded

    const titleInput = el('input', {
        class: 'card-title-input',
        'aria-label': t('editor.section.title'),
        oninput: (e: Event) => {
            section.title = (e.target as HTMLInputElement).value
            refreshPreview()
            persist()
        }
    })
    titleInput.value = section.title

    dropTarget(card, 'section', 'sections', index, state.sections)

    card.appendChild(
        el('div', { class: 'card-head' }, [
            dragGrip('section', 'sections', index, card),
            collapseToggle(card, body, section.id),
            titleInput,
            iconBtn(
                IC.up,
                t('editor.section.moveUp'),
                () => {
                    move(state.sections, index, index - 1)
                    applyAndRefresh()
                },
                { disabled: index === 0 }
            ),
            iconBtn(
                IC.down,
                t('editor.section.moveDown'),
                () => {
                    move(state.sections, index, index + 1)
                    applyAndRefresh()
                },
                { disabled: index === state.sections.length - 1 }
            ),
            iconBtn(IC.copy, t('editor.section.duplicate'), () => {
                state.sections.splice(index + 1, 0, duplicateSection(section))
                applyAndRefresh()
            }),
            iconBtn(
                section.visible ? IC.eye : IC.eyeOff,
                t(section.visible ? 'editor.section.hide' : 'editor.section.show'),
                () => {
                    section.visible = !section.visible
                    applyAndRefresh()
                }
            ),
            iconBtn(
                IC.trash,
                t('editor.section.delete'),
                () => {
                    state.sections = state.sections.filter(s => s.id !== section.id)
                    applyAndRefresh()
                },
                { danger: true }
            )
        ])
    )

    if (styleOf(state.settings.template).layout === 'sidebar') {
        body.appendChild(columnPicker(section))
    }
    body.appendChild(pageFlowPicker(section))

    if (section.type === 'summary') {
        body.appendChild(
            richField(t('editor.section.text'), section.text, v => {
                section.text = v
            })
        )
    } else if (section.type === 'skills' || section.type === 'interests') {
        body.appendChild(
            fieldInput(
                t(section.type === 'skills' ? 'editor.section.skills' : 'editor.section.items'),
                section.skills,
                v => {
                    section.skills = v
                },
                { textarea: true, hint: t('editor.table.commaHint') }
            )
        )
    } else if (section.type === 'matrix') {
        body.appendChild(columnManager(section))
        section.rows.forEach((row, ri) => {
            body.appendChild(matrixEditor(section, row, ri))
        })
        body.appendChild(
            el('button', {
                class: 'add-entry',
                text: t('editor.section.addRow'),
                onclick: () => {
                    section.rows.push({ id: uid(), cells: emptyCells(section) })
                    applyAndRefresh()
                }
            })
        )
    } else if (section.type === 'languages') {
        section.entries.forEach((entry, ei) => {
            body.appendChild(languageEditor(section, entry, ei))
        })
        body.appendChild(
            el('button', {
                class: 'add-entry',
                text: t('editor.section.addLanguage'),
                onclick: () => {
                    section.entries.push({ id: uid(), lang: '', level: '' })
                    applyAndRefresh()
                }
            })
        )
    } else {
        const labels = ENTRY_LABEL_KEYS[section.type]
        section.entries.forEach((entry, ei) => {
            body.appendChild(entryEditor(section, entry, ei, labels))
        })
        body.appendChild(
            el('button', {
                class: 'add-entry',
                text: t('editor.section.addEntry'),
                onclick: () => {
                    section.entries.push({
                        id: uid(),
                        role: '',
                        org: '',
                        loc: '',
                        start: '',
                        end: '',
                        desc: ''
                    })
                    applyAndRefresh()
                }
            })
        )
    }

    card.appendChild(body)
    return card
}
export function addSectionCard(state: Resume): HTMLDivElement {
    function addBtn(label: string, factory: () => Section): HTMLButtonElement {
        return el('button', {
            class: 'btn',
            text: t('editor.add.button', { label }),
            onclick: () => {
                state.sections.push(factory())
                applyAndRefresh()
            }
        })
    }

    return el('div', { class: 'card', 'data-nav-id': 'add-section' }, [
        el('div', { class: 'card-head' }, [
            el('div', { class: 'card-title-static', text: t('editor.add.title') })
        ]),
        el('div', { class: 'card-body' }, [
            el(
                'div',
                { class: 'add-section-row' },
                SECTION_PRESETS.map(preset => addBtn(t(preset.label), () => buildSection(preset)))
            )
        ])
    ])
}
