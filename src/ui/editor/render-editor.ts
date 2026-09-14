import { getState, persist, replaceState } from '@/app/store'
import { QUICK_FIELDS } from '@/core/constants'
import { styleOf } from '@/core/style'
import { byId, el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { animateCollapse } from '@/ui/dom/motion'
import { refreshAll, refreshPreview } from '@/app/refresh'
import { defaultResume } from '@/core/state'
import { uid } from '@/shared/uid'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { hasEntries, isMatrixSection } from '@/core/types'
import { emptyCells, isSubhead, tableMode } from '@/core/table'
import type {
    CellAlign,
    ColumnKey,
    DetailEntry,
    DetailSection,
    DetailSectionType,
    LanguageEntry,
    LanguagesSection,
    MatrixRow,
    MatrixSection,
    PhotoPosKey,
    Resume,
    Section,
    TableColumn,
    Uid
} from '@/core/types'
import { dragGrip, dropTarget, move } from './dnd'
import { fieldInput, richField, setPhotoFromFile } from './fields'
import { SECTION_PRESETS, buildSection } from './presets'
import { isCollapsed, toggleCollapsed } from './collapse'
import { renderNav } from './render-nav'

let confirmingReset = false

type EntryLabelKeys = { role: MessageKey; org: MessageKey }

const ENTRY_LABEL_KEYS: Record<DetailSectionType, EntryLabelKeys> = {
    experience: { role: 'editor.entry.jobTitle', org: 'editor.entry.company' },
    education: { role: 'editor.entry.degree', org: 'editor.entry.school' },
    custom: { role: 'editor.entry.title', org: 'editor.entry.subtitle' }
}

const PHOTO_POSITIONS: { value: PhotoPosKey; label: MessageKey }[] = [
    { value: 'left', label: 'editor.personal.photoLeft' },
    { value: 'center', label: 'editor.personal.photoCentre' },
    { value: 'right', label: 'editor.personal.photoRight' }
]

function applyAndRefresh(): void {
    refreshAll()
    persist()
}

function personalCard(state: Resume): HTMLDivElement {
    const p = state.personal

    function bind(key: 'name' | 'title') {
        return (v: string) => {
            p[key] = v
        }
    }

    const photoInput = el('input', {
        type: 'file',
        accept: 'image/*',
        hidden: '',
        'aria-label': t('editor.personal.choosePhoto'),
        onchange: (e: Event) => {
            const input = e.target as HTMLInputElement
            const file = input.files?.[0]
            input.value = ''
            if (file) setPhotoFromFile(file)
        }
    })

    const photoRow = el('div', { class: 'photo-row' }, [
        photoInput,
        p.photo
            ? el('img', {
                  class: 'photo-thumb',
                  src: p.photo,
                  alt: t('editor.personal.photoPreview')
              })
            : null,
        el('button', {
            class: 'btn small',
            text: t(p.photo ? 'editor.personal.replacePhoto' : 'editor.personal.addPhoto'),
            onclick: () => photoInput.click()
        }),
        p.photo
            ? el('button', {
                  class: 'btn small ghost danger-text',
                  text: t('editor.personal.removePhoto'),
                  onclick: () => {
                      delete p.photo
                      applyAndRefresh()
                  }
              })
            : null
    ])

    const photoPos = state.settings.photoPos ?? 'right'
    const positionSeg = el(
        'div',
        { class: 'seg', role: 'group', 'aria-label': t('editor.personal.photoPosition') },
        PHOTO_POSITIONS.map(choice =>
            el('button', {
                type: 'button',
                text: t(choice.label),
                'aria-pressed': String(choice.value === photoPos),
                onclick: () => {
                    state.settings.photoPos = choice.value
                    applyAndRefresh()
                }
            })
        )
    )

    const body = el('div', { class: 'card-body' }, [
        fieldInput(t('editor.personal.fullName'), p.name, bind('name')),
        fieldInput(t('editor.personal.jobTitle'), p.title, bind('title')),
        el('div', { class: 'field' }, [
            el('label', { text: t('editor.personal.photo') }),
            photoRow,
            p.photo ? positionSeg : null,
            p.photo && styleOf(state.settings.template).layout === 'sidebar'
                ? el('p', { class: 'hint', text: t('editor.personal.photoSidebar') })
                : null
        ]),
        el('div', { class: 'field' }, [el('label', { text: t('editor.personal.contactFields') })])
    ])

    p.contacts.forEach((item, i) => {
        const labelInput = el('input', {
            class: 'row-label',
            'aria-label': t('editor.personal.fieldName'),
            placeholder: t('editor.personal.fieldPlaceholder'),
            oninput: (e: Event) => {
                item.label = (e.target as HTMLInputElement).value
                refreshPreview()
                persist()
            }
        })
        labelInput.value = item.label

        const valueInput = el('input', {
            'aria-label': t('editor.personal.fieldValue', {
                field: item.label || t('editor.personal.fieldPlaceholder')
            }),
            placeholder: t('editor.personal.valuePlaceholder'),
            oninput: (e: Event) => {
                item.value = (e.target as HTMLInputElement).value
                refreshPreview()
                persist()
            }
        })
        valueInput.value = item.value

        const row = el('div', { class: 'contact-row', 'data-motion-id': item.id })
        row.appendChild(labelInput)
        row.appendChild(valueInput)
        row.appendChild(
            el('div', { class: 'row-actions' }, [
                dragGrip('contact', 'personal', i, row),
                iconBtn(
                    IC.up,
                    t('editor.personal.moveFieldUp'),
                    () => {
                        move(p.contacts, i, i - 1)
                        applyAndRefresh()
                    },
                    { disabled: i === 0 }
                ),
                iconBtn(
                    IC.down,
                    t('editor.personal.moveFieldDown'),
                    () => {
                        move(p.contacts, i, i + 1)
                        applyAndRefresh()
                    },
                    { disabled: i === p.contacts.length - 1 }
                ),
                iconBtn(
                    IC.trash,
                    t('editor.personal.deleteField'),
                    () => {
                        p.contacts = p.contacts.filter(x => x.id !== item.id)
                        applyAndRefresh()
                    },
                    { danger: true }
                )
            ])
        )
        dropTarget(row, 'contact', 'personal', i, p.contacts)
        body.appendChild(row)
    })

    const present = new Set(p.contacts.map(c => c.label.trim().toLowerCase()))
    const quickRow = el('div', { class: 'add-section-row' })

    QUICK_FIELDS.forEach(label => {
        if (present.has(label.toLowerCase())) return
        quickRow.appendChild(
            el('button', {
                class: 'btn small',
                text: `+ ${label}`,
                onclick: () => {
                    p.contacts.push({ id: uid(), label, value: '' })
                    applyAndRefresh()
                }
            })
        )
    })

    quickRow.appendChild(
        el('button', {
            class: 'btn small ghost',
            text: t('editor.personal.customField'),
            onclick: () => {
                p.contacts.push({ id: uid(), label: '', value: '' })
                applyAndRefresh()
            }
        })
    )

    body.appendChild(quickRow)
    body.appendChild(
        el('div', {
            class: 'hint',
            text: t('editor.personal.fieldsHint')
        })
    )

    return el('div', { class: 'card', 'data-nav-id': 'personal' }, [
        el('div', { class: 'card-head' }, [
            el('div', { class: 'card-title-static', text: t('editor.personal.title') })
        ]),
        body
    ])
}

function entryToolbar<T extends { id: Uid; hidden?: boolean }>(
    section: { id: Uid },
    entries: T[],
    entry: T,
    index: number,
    entryNode: HTMLElement,
    hideable: boolean
): HTMLDivElement {
    return el('div', { class: 'entry-toolbar' }, [
        dragGrip('entry', section.id, index, entryNode),
        iconBtn(
            IC.up,
            t('editor.entry.moveUp'),
            () => {
                move(entries, index, index - 1)
                applyAndRefresh()
            },
            { disabled: index === 0 }
        ),
        iconBtn(
            IC.down,
            t('editor.entry.moveDown'),
            () => {
                move(entries, index, index + 1)
                applyAndRefresh()
            },
            { disabled: index === entries.length - 1 }
        ),
        iconBtn(IC.copy, t('editor.entry.duplicate'), () => {
            entries.splice(index + 1, 0, { ...entry, id: uid() })
            applyAndRefresh()
        }),
        hideable
            ? iconBtn(
                  entry.hidden ? IC.eyeOff : IC.eye,
                  t(entry.hidden ? 'editor.entry.show' : 'editor.entry.hide'),
                  () => {
                      entry.hidden = !entry.hidden
                      applyAndRefresh()
                  }
              )
            : null,
        iconBtn(
            IC.trash,
            t('editor.entry.delete'),
            () => {
                const at = entries.findIndex(x => x.id === entry.id)
                if (at !== -1) entries.splice(at, 1)
                applyAndRefresh()
            },
            { danger: true }
        )
    ])
}

function entryEditor(
    section: DetailSection,
    entry: DetailEntry,
    index: number,
    labels: EntryLabelKeys
): HTMLDivElement {
    function bind(key: 'role' | 'org' | 'loc' | 'start' | 'end' | 'desc' | 'link') {
        return (v: string) => {
            entry[key] = v
        }
    }

    const node = el('div', {
        class: `entry${entry.hidden ? ' hidden-entry' : ''}`,
        'data-motion-id': entry.id
    })
    dropTarget(node, 'entry', section.id, index, section.entries)

    const children = [
        entryToolbar(section, section.entries, entry, index, node, true),
        fieldInput(t(labels.role), entry.role, bind('role')),
        el('div', { class: 'field-row' }, [
            fieldInput(t(labels.org), entry.org, bind('org')),
            fieldInput(t('editor.entry.location'), entry.loc, bind('loc'), {
                placeholder: t('editor.entry.locationPlaceholder')
            })
        ]),
        el('div', { class: 'field-row' }, [
            fieldInput(t('editor.entry.start'), entry.start, bind('start'), {
                placeholder: t('editor.entry.startPlaceholder')
            }),
            fieldInput(t('editor.entry.end'), entry.end, bind('end'), {
                placeholder: t('editor.entry.endPlaceholder')
            })
        ]),
        fieldInput(t('editor.entry.link'), entry.link ?? '', bind('link'), {
            placeholder: t('editor.entry.linkPlaceholder')
        }),
        richField(t('editor.entry.description'), entry.desc, bind('desc'), {
            hint: t('editor.entry.descriptionHint')
        })
    ]
    children.forEach(child => node.appendChild(child))
    return node
}

function languageEditor(
    section: LanguagesSection,
    entry: LanguageEntry,
    index: number
): HTMLDivElement {
    const node = el('div', { class: 'entry', 'data-motion-id': entry.id })
    dropTarget(node, 'entry', section.id, index, section.entries)

    const children = [
        entryToolbar(section, section.entries, entry, index, node, false),
        el('div', { class: 'field-row' }, [
            fieldInput(t('editor.entry.language'), entry.lang, v => {
                entry.lang = v
            }),
            fieldInput(
                t('editor.entry.level'),
                entry.level,
                v => {
                    entry.level = v
                },
                { placeholder: t('editor.entry.levelPlaceholder') }
            )
        ])
    ]
    children.forEach(child => node.appendChild(child))
    return node
}

/** Resizes one row to the section's cell count, keeping whatever was typed. */
function reshapeRow(section: MatrixSection, row: MatrixRow): void {
    const width = emptyCells(section).length
    row.cells = Array.from({ length: width }, (_unused, i) => row.cells[i] ?? '')
}

/** Restores the invariant that every row carries exactly one cell per column. */
function reshapeRows(section: MatrixSection): void {
    section.rows.forEach(row => reshapeRow(section, row))
}

const ROW_KINDS: { value: 'row' | 'subhead'; label: MessageKey }[] = [
    { value: 'row', label: 'editor.table.row' },
    { value: 'subhead', label: 'editor.table.subheading' }
]

function rowKindPicker(section: MatrixSection, row: MatrixRow): HTMLDivElement {
    const current = row.kind ?? 'row'
    const seg = el(
        'div',
        { class: 'seg', role: 'group', 'aria-label': t('editor.table.rowType') },
        ROW_KINDS.map(choice =>
            el('button', {
                type: 'button',
                text: t(choice.label),
                'aria-pressed': String(choice.value === current),
                onclick: () => {
                    if (current === choice.value) return
                    row.kind = choice.value
                    reshapeRow(section, row)
                    applyAndRefresh()
                }
            })
        )
    )
    return el('div', { class: 'field' }, [el('label', { text: t('editor.table.rowType') }), seg])
}

function cellLabel(section: MatrixSection, index: number): string {
    if (tableMode(section) === 'list')
        return t(index === 0 ? 'editor.table.label' : 'editor.table.values')
    const label = section.columns[index]?.label.trim()
    return label ? label : t('editor.table.column', { number: index + 1 })
}

function cellOptions(list: boolean, index: number): { placeholder?: string; hint?: string } {
    if (!list) return {}
    return index === 0
        ? { placeholder: t('editor.table.labelPlaceholder') }
        : { hint: t('editor.table.commaHint') }
}

function matrixEditor(section: MatrixSection, row: MatrixRow, index: number): HTMLDivElement {
    const node = el('div', { class: 'entry', 'data-motion-id': row.id })
    dropTarget(node, 'entry', section.id, index, section.rows)

    node.appendChild(entryToolbar(section, section.rows, row, index, node, false))
    node.appendChild(rowKindPicker(section, row))

    if (isSubhead(row)) {
        node.appendChild(
            fieldInput(t('editor.table.subheading'), row.cells[0] ?? '', v => {
                row.cells[0] = v
            })
        )
        return node
    }

    const list = tableMode(section) === 'list'
    const count = list ? 2 : section.columns.length
    node.appendChild(
        el(
            'div',
            { class: 'field-row' },
            Array.from({ length: count }, (_unused, i) =>
                fieldInput(
                    cellLabel(section, i),
                    row.cells[i] ?? '',
                    v => {
                        row.cells[i] = v
                    },
                    cellOptions(list, i)
                )
            )
        )
    )
    return node
}

const ALIGN_CHOICES: { value: CellAlign; label: MessageKey }[] = [
    { value: 'left', label: 'editor.table.alignLeft' },
    { value: 'right', label: 'editor.table.alignRight' }
]

function addColumn(section: MatrixSection): void {
    section.columns.push({ id: uid(), label: '' })
    reshapeRows(section)
    applyAndRefresh()
}

function removeColumn(section: MatrixSection, index: number): void {
    section.columns.splice(index, 1)
    if (section.columns.length) section.rows.forEach(row => row.cells.splice(index, 1))
    reshapeRows(section)
    applyAndRefresh()
}

function seedColumns(section: MatrixSection): void {
    const width = Math.max(2, ...section.rows.map(row => row.cells.length))
    section.columns = Array.from({ length: width }, () => ({ id: uid(), label: '' }))
    reshapeRows(section)
    applyAndRefresh()
}

function columnRow(section: MatrixSection, column: TableColumn, index: number): HTMLDivElement {
    const nameInput = el('input', {
        class: 'row-label',
        'aria-label': t('editor.table.columnName', { number: index + 1 }),
        placeholder: t('editor.table.column', { number: index + 1 }),
        oninput: (e: Event) => {
            column.label = (e.target as HTMLInputElement).value
            refreshPreview()
            persist()
        }
    })
    nameInput.value = column.label

    const weightInput = el('input', {
        class: 'row-label',
        type: 'number',
        min: '1',
        step: '1',
        'aria-label': t('editor.table.columnWidth', { number: index + 1 }),
        oninput: (e: Event) => {
            const next = Number((e.target as HTMLInputElement).value)
            column.weight = Number.isFinite(next) && next > 0 ? next : 1
            refreshPreview()
            persist()
        }
    })
    weightInput.value = String(column.weight ?? 1)

    const alignSeg = el(
        'div',
        {
            class: 'seg',
            role: 'group',
            'aria-label': t('editor.table.columnAlign', { number: index + 1 })
        },
        ALIGN_CHOICES.map(choice =>
            el('button', {
                type: 'button',
                text: t(choice.label),
                'aria-pressed': String(choice.value === (column.align ?? 'left')),
                onclick: () => {
                    column.align = choice.value
                    applyAndRefresh()
                }
            })
        )
    )

    return el('div', { class: 'contact-row' }, [
        nameInput,
        el('div', { class: 'photo-row' }, [weightInput, alignSeg]),
        el('div', { class: 'row-actions' }, [
            iconBtn(
                IC.trash,
                t('editor.table.deleteColumn', { number: index + 1 }),
                () => {
                    removeColumn(section, index)
                },
                { danger: true }
            )
        ])
    ])
}

/** Declares the table shape: no columns is the labelled list, columns make a headed table. */
function columnManager(section: MatrixSection): HTMLDivElement {
    const box = el('div', { class: 'field' }, [el('label', { text: t('editor.table.columns') })])

    if (tableMode(section) === 'list') {
        box.appendChild(
            el('div', { class: 'add-section-row' }, [
                el('button', {
                    class: 'btn small',
                    text: t('editor.table.addColumns'),
                    onclick: () => seedColumns(section)
                })
            ])
        )
        box.appendChild(
            el('div', {
                class: 'hint',
                text: t('editor.table.listHint')
            })
        )
        return box
    }

    section.columns.forEach((column, ci) => box.appendChild(columnRow(section, column, ci)))
    box.appendChild(
        el('div', { class: 'add-section-row' }, [
            el('button', {
                class: 'btn small',
                text: t('editor.table.addColumn'),
                onclick: () => addColumn(section)
            })
        ])
    )
    box.appendChild(
        el('div', {
            class: 'hint',
            text: t('editor.table.tableHint')
        })
    )
    return box
}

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

function sectionCard(state: Resume, section: Section, index: number): HTMLDivElement {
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

function addSectionCard(state: Resume): HTMLDivElement {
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

export function renderEditor(state: Resume): void {
    const editor = byId('editor')
    editor.innerHTML = ''
    renderNav(state)
    editor.appendChild(personalCard(state))
    state.sections.forEach((section, i) => {
        editor.appendChild(sectionCard(state, section, i))
    })
    editor.appendChild(addSectionCard(state))
    editor.appendChild(
        el('div', { class: 'danger-zone' }, [
            el('button', {
                class: 'btn ghost danger-text',
                text: t(confirmingReset ? 'editor.resetConfirm' : 'editor.reset'),
                onclick: () => {
                    if (!confirmingReset) {
                        confirmingReset = true
                        renderEditor(getState())
                        setTimeout(() => {
                            confirmingReset = false
                            renderEditor(getState())
                        }, 4000)
                        return
                    }
                    confirmingReset = false
                    replaceState(defaultResume())
                    applyAndRefresh()
                }
            })
        ])
    )
}
