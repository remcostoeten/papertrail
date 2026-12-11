import { el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { uid } from '@/shared/uid'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import type {
    DetailEntry,
    DetailSection,
    DetailSectionType,
    LanguageEntry,
    LanguagesSection,
    Uid
} from '@/core/types'
import { dragGrip, dropTarget, move } from './dnd'
import { applyAndRefresh, fieldInput, richField } from './fields'

export type EntryLabelKeys = { role: MessageKey; org: MessageKey }

export const ENTRY_LABEL_KEYS: Record<DetailSectionType, EntryLabelKeys> = {
    experience: { role: 'editor.entry.jobTitle', org: 'editor.entry.company' },
    education: { role: 'editor.entry.degree', org: 'editor.entry.school' },
    custom: { role: 'editor.entry.title', org: 'editor.entry.subtitle' }
}

export function entryToolbar<T extends { id: Uid; hidden?: boolean }>(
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

export function entryEditor(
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
export function languageEditor(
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
