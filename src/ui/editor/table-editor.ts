import { persist } from '@/app/store'
import { el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { refreshPreview } from '@/app/refresh'
import { uid } from '@/shared/uid'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { emptyCells, isSubhead, tableMode } from '@/core/table'
import type { CellAlign, MatrixRow, MatrixSection, TableColumn } from '@/core/types'
import { dropTarget } from './dnd'
import { applyAndRefresh, fieldInput } from './fields'
import { entryToolbar } from './entry-editors'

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
export function matrixEditor(
    section: MatrixSection,
    row: MatrixRow,
    index: number
): HTMLDivElement {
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
export function columnManager(section: MatrixSection): HTMLDivElement {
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
