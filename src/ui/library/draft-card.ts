import { deleteDraft, library, persist } from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { uid } from '@/shared/uid'
import { migrate } from '@/core/state'
import type { Draft, Uid } from '@/core/types'
import { localeTag, t } from '@/i18n/locale'
import { shareAction, sharePanel } from './share-panel'
import { draftThumbnail } from './thumbnail'
import {
    cloneResume,
    closeLibrary,
    redrawLibrary,
    renamingId,
    setRenamingId,
    switchDraft
} from './library-state'

/** How long a delete stays armed. The drain on `.confirming` is driven off the same value. */
const CONFIRM_WINDOW_MS = 4000

let deletingId: Uid | null = null

function openDraft(id: Uid): void {
    closeLibrary()
    if (id !== library.currentId) switchDraft(id)
}

function relativeUpdated(stamp: number): string {
    const diff = Date.now() - stamp
    const minute = 60_000
    const hour = 60 * minute
    const day = 24 * hour
    if (diff < minute) return t('library.updatedJustNow')
    if (diff < hour) return t('library.updatedMinutes', { count: Math.floor(diff / minute) })
    if (diff < day) return t('library.updatedHours', { count: Math.floor(diff / hour) })
    if (diff < 7 * day) return t('library.updatedDays', { count: Math.floor(diff / day) })
    return t('library.updatedOn', {
        date: new Date(stamp).toLocaleDateString(localeTag(), {
            month: 'short',
            day: 'numeric',
            year: diff > 300 * day ? 'numeric' : undefined
        })
    })
}

function renameField(entry: Draft): HTMLElement {
    const input = el('input', {
        class: 'draft-rename',
        value: entry.name,
        'aria-label': t('library.draftName'),
        maxlength: 120
    })

    function commit(): void {
        setRenamingId(null)
        entry.name = input.value.trim()
        if (entry.id === library.currentId) byId('draftNameLabel').textContent = entry.name
        persist()
        redrawLibrary()
    }

    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault()
            commit()
        }
        if (e.key === 'Escape') {
            e.preventDefault()
            setRenamingId(null)
            redrawLibrary()
        }
    })
    input.addEventListener('blur', () => {
        if (renamingId() === entry.id) commit()
    })
    queueMicrotask(() => {
        input.focus()
        input.select()
    })
    return input
}

function deleteButton(entry: Draft, isCurrent: boolean): HTMLElement {
    const confirming = deletingId === entry.id
    const button = iconBtn(
        IC.trash,
        confirming ? t('library.confirmDelete') : t('library.delete'),
        () => {
            if (!confirming) {
                deletingId = entry.id
                redrawLibrary()
                setTimeout(() => {
                    if (deletingId === entry.id) {
                        deletingId = null
                        redrawLibrary()
                    }
                }, CONFIRM_WINDOW_MS)
                return
            }
            deletingId = null
            deleteDraft(entry.id)
            const first = library.drafts[0]
            if (isCurrent && first) {
                switchDraft(first.id)
            } else {
                redrawLibrary()
                persist()
            }
        },
        { danger: true, name: 'trash' }
    )
    if (confirming) {
        button.classList.add('confirming')
        button.style.setProperty('--confirm-window', `${CONFIRM_WINDOW_MS}ms`)
    }
    return button
}

function sampleChip(entry: Draft): HTMLElement | null {
    if (!entry.sample) return null
    return el('span', { class: 'sample-chip', text: t('library.sampleChip') })
}

function cardActions(entry: Draft, isCurrent: boolean): HTMLElement {
    const actions = el('div', { class: 'draft-actions' })

    actions.appendChild(
        iconBtn(
            IC.edit,
            t('library.rename'),
            () => {
                setRenamingId(entry.id)
                redrawLibrary()
            },
            { name: 'edit' }
        )
    )

    actions.appendChild(
        iconBtn(
            IC.copy,
            t('library.duplicate'),
            () => {
                const copy: Draft = {
                    id: uid(),
                    name: `${entry.name} (copy)`,
                    updated: Date.now(),
                    data: cloneResume(entry.data)
                }
                library.drafts.push(copy)
                switchDraft(copy.id)
            },
            { name: 'copy' }
        )
    )

    const startShare = shareAction(entry.id)
    if (startShare) actions.appendChild(startShare)

    if (library.drafts.length > 1) actions.appendChild(deleteButton(entry, isCurrent))

    return actions
}

export function draftCard(entry: Draft): HTMLElement {
    const isCurrent = entry.id === library.currentId
    const name = entry.name || t('library.untitled')

    const open = el(
        'button',
        {
            class: 'draft-open',
            'aria-label': isCurrent ? t('library.backTo', { name }) : t('library.open', { name }),
            onclick: () => openDraft(entry.id)
        },
        [draftThumbnail(migrate(entry.data))]
    )

    const title =
        renamingId() === entry.id
            ? renameField(entry)
            : el('button', {
                  class: 'draft-name',
                  text: name,
                  title: t('library.openDraft'),
                  onclick: () => openDraft(entry.id)
              })

    const meta = el('div', { class: 'draft-meta' }, [
        el('div', { class: 'draft-name-row' }, [
            title,
            isCurrent ? el('span', { class: 'current-tag', text: t('library.editing') }) : null
        ]),
        el('time', {
            text: relativeUpdated(entry.updated),
            datetime: new Date(entry.updated).toISOString()
        }),
        sampleChip(entry)
    ])

    return el(
        'article',
        { class: `draft-card${isCurrent ? ' current' : ''}`, 'data-id': entry.id },
        [
            el('div', { class: 'draft-top' }, [open, cardActions(entry, isCurrent)]),
            el('div', { class: 'draft-foot' }, [meta]),
            sharePanel(entry.id, entry.updated)
        ]
    )
}
