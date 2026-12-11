import {
    draft as currentDraft,
    library,
    persist,
    replaceLibrary,
    replaceState,
    switchDraft as setCurrentDraft
} from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { refreshAll } from '@/app/refresh'
import { downloadText } from '@/shared/download'
import {
    createNamedRevision,
    recoverableDeletions,
    restoreDeleted,
    restoreRevision,
    revisionsOf
} from '@/core/recovery'
import { createLibraryBackup, parseLibraryBackup } from '@/core/backup'
import type { Revision, Uid } from '@/core/types'
import { localeTag, plural, t } from '@/i18n/locale'
import { say } from './library-messages'
import { redrawLibrary } from './library-state'

function fullDate(stamp: number): string {
    return new Date(stamp).toLocaleString(localeTag(), {
        dateStyle: 'medium',
        timeStyle: 'short'
    })
}

function restoreCheckpoint(revision: Revision): void {
    const entry = currentDraft()
    const restored = restoreRevision(entry, revision.id)
    if (!restored) return
    createNamedRevision(entry, 'Before restore', Date.now())
    replaceState(restored)
    persist()
    refreshAll()
    renderRecovery()
}

function revisionRow(revision: Revision): HTMLElement {
    return el('li', { class: 'recovery-row' }, [
        el('div', {}, [
            el('strong', { text: revision.label || t('library.automaticCheckpoint') }),
            el('time', {
                text: fullDate(revision.at),
                datetime: new Date(revision.at).toISOString()
            })
        ]),
        el('button', {
            type: 'button',
            class: 'btn small ghost',
            text: t('library.restore'),
            onclick: () => restoreCheckpoint(revision)
        })
    ])
}

function historyRecoveryGroup(): HTMLElement {
    const entry = currentDraft()
    const revisions = revisionsOf(entry)
        .slice()
        .sort((a, b) => b.at - a.at)
    return el('section', { class: 'recovery-group' }, [
        el('h4', { text: t('library.history', { name: entry.name || t('library.untitled') }) }),
        revisions.length
            ? el('ul', {}, revisions.map(revisionRow))
            : el('p', {
                  class: 'recovery-empty',
                  text: t('library.noCheckpoints')
              })
    ])
}

function restoreTrash(id: Uid): void {
    const restored = restoreDeleted(library, id, Date.now())
    if (!restored) return
    setCurrentDraft(restored.id)
    persist()
    refreshAll()
    redrawLibrary()
}

function trashRecoveryGroup(): HTMLElement {
    const deleted = recoverableDeletions(library)
        .slice()
        .sort((a, b) => b.at - a.at)
    return el('section', { class: 'recovery-group' }, [
        el('h4', {
            text: deleted.length
                ? t('library.recentlyDeletedCount', { count: deleted.length })
                : t('library.recentlyDeleted')
        }),
        deleted.length
            ? el(
                  'ul',
                  {},
                  deleted.map(stone =>
                      el('li', { class: 'recovery-row' }, [
                          el('div', {}, [
                              el('strong', { text: stone.draft?.name || t('library.untitled') }),
                              el('time', {
                                  text: t('library.deletedAt', { date: fullDate(stone.at) }),
                                  datetime: new Date(stone.at).toISOString()
                              })
                          ]),
                          el('button', {
                              type: 'button',
                              class: 'btn small ghost',
                              text: t('library.recover'),
                              onclick: () => restoreTrash(stone.id)
                          })
                      ])
                  )
              )
            : el('p', { class: 'recovery-empty', text: t('library.trashEmpty') })
    ])
}

export function renderRecovery(): void {
    byId('recoveryBody').replaceChildren(historyRecoveryGroup(), trashRecoveryGroup())
}

export function downloadLibraryBackup(): void {
    const stamp = new Date().toISOString().slice(0, 10)
    downloadText(
        `papertrail-library-${stamp}.json`,
        JSON.stringify(createLibraryBackup(library), null, 2)
    )
}

export async function restoreLibraryFile(file: File): Promise<void> {
    say('recoveryError', null)
    say('recoveryState', null)

    let parsed: unknown
    try {
        parsed = JSON.parse(await file.text()) as unknown
    } catch {
        say('recoveryError', () => t('library.fileNotJson'))
        return
    }

    const restored = parseLibraryBackup(parsed)
    if (!restored) {
        say('recoveryError', () => t('library.notBackup'))
        return
    }
    if (!window.confirm(t('library.confirmReplace'))) return

    try {
        replaceLibrary(restored)
    } catch {
        say('recoveryError', () => t('library.backupTooLarge'))
        return
    }
    refreshAll()
    const count = restored.drafts.length
    say('recoveryState', () => plural(count, 'library.restored.one', 'library.restored.other'))
    redrawLibrary()
}
