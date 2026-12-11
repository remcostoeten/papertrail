import { draft as currentDraft, library, persist } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { noop } from '@/shared/noop'
import { isTransientHidden } from '@/ui/dom/motion'
import { createNamedRevision } from '@/core/recovery'
import type { Draft } from '@/core/types'
import { plural, t } from '@/i18n/locale'
import { setShareRedraw } from './share-panel'
import { releaseThumbnails } from './thumbnail'
import { relabelMessages } from './library-messages'
import { closeLibrary, isOpen, setLibraryRedraw } from './library-state'
import { renderTemplateGallery } from './template-gallery'
import { draftCard } from './draft-card'
import { downloadLibraryBackup, renderRecovery, restoreLibraryFile } from './recovery-panel'
import { clearSample, createDraft, cycleSample, syncExampleControls } from './example-drafts'
import {
    closeImportPanel,
    closePanelsExcept,
    openImportPanel,
    wireImportExport
} from './import-export'

export { claimExampleRequest, loadNextExample, newDraft } from './example-drafts'
export { startImport, type ImportKind } from './import-export'

type SortKey = 'updated' | 'name'
type Mode = 'grid' | 'list'

const PREFS_KEY = 'papertrail:library-view'

let sortKey: SortKey = 'updated'
let mode: Mode = 'grid'

setLibraryRedraw(renderLibrary)

function loadPrefs(): void {
    try {
        const raw = localStorage.getItem(PREFS_KEY)
        if (!raw) return
        const prefs = JSON.parse(raw) as {
            sort?: SortKey
            mode?: Mode
        }
        if (prefs.sort === 'updated' || prefs.sort === 'name') sortKey = prefs.sort
        if (prefs.mode === 'grid' || prefs.mode === 'list') mode = prefs.mode
    } catch {
        noop()
    }
}

function savePrefs(): void {
    try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: sortKey, mode }))
    } catch {
        noop()
    }
}

function sortedDrafts(): Draft[] {
    const drafts = library.drafts.slice()
    if (sortKey === 'name') {
        const untitled = t('library.untitled')
        return drafts.sort((a, b) => (a.name || untitled).localeCompare(b.name || untitled))
    }
    return drafts.sort((a, b) => b.updated - a.updated)
}

function syncControls(): void {
    byId<HTMLSelectElement>('libSort').value = sortKey
    byId('libView')
        .querySelectorAll<HTMLButtonElement>('button[data-mode]')
        .forEach(button =>
            button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
        )
    byId('libList').setAttribute('data-mode', mode)
}

export function renderLibrary(): void {
    const drafts = sortedDrafts()
    const count = library.drafts.length
    byId('draftNameLabel').textContent = currentDraft().name
    byId('libCount').textContent = plural(count, 'library.count.one', 'library.count.other')
    renderTemplateGallery()
    syncExampleControls()
    relabelMessages()

    // Typesetting every draft is far too much work to redo on each keystroke, so the grid only
    // draws while it is on screen; opening it always redraws.
    if (!isOpen()) return

    syncControls()
    const libList = byId('libList')
    releaseThumbnails(libList)
    libList.innerHTML = ''
    drafts.forEach(entry => libList.appendChild(draftCard(entry)))
    if (!byId('recoveryPanel').hidden) renderRecovery()
}

function wireViewControls(): void {
    byId<HTMLSelectElement>('libSort').addEventListener('change', e => {
        sortKey = (e.target as HTMLSelectElement).value as SortKey
        savePrefs()
        renderLibrary()
    })

    byId('libView').addEventListener('click', e => {
        const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]')
        if (!button) return
        mode = button.dataset.mode as Mode
        savePrefs()
        renderLibrary()
    })

    byId('importToggle').addEventListener('click', () => {
        if (isTransientHidden(byId('importPanel'))) openImportPanel()
        else closeImportPanel()
    })

    byId('templateToggle').addEventListener('click', () => {
        const panel = byId('templatePanel')
        if (panel.hidden) closePanelsExcept('templatePanel')
        panel.hidden = !panel.hidden
        byId('templateToggle').setAttribute('aria-expanded', String(!panel.hidden))
        if (!panel.hidden) panel.querySelector<HTMLButtonElement>('button')?.focus()
    })
    byId('recoveryToggle').addEventListener('click', () => {
        const panel = byId('recoveryPanel')
        if (panel.hidden) closePanelsExcept('recoveryPanel')
        panel.hidden = !panel.hidden
        byId('recoveryToggle').setAttribute('aria-expanded', String(!panel.hidden))
        if (!panel.hidden) renderRecovery()
    })
    byId('checkpointBtn').addEventListener('click', () => {
        const label = window.prompt(t('library.checkpointName'), 'Manual checkpoint')
        if (label === null) return
        createNamedRevision(currentDraft(), label, Date.now())
        persist()
        renderRecovery()
    })
    byId('exampleBtn').addEventListener('click', cycleSample)
    byId('clearExampleBtn').addEventListener('click', clearSample)

    byId('libraryClose').addEventListener('click', closeLibrary)
}

export function wireLibrary(): void {
    loadPrefs()
    setShareRedraw(renderLibrary)
    wireViewControls()

    // Edits elsewhere only call persist(), so the grid would still show the timestamps and
    // share state it was last drawn with. Redraw as the view opens.
    byId('libraryBtn').addEventListener('click', () => renderLibrary())

    byId('newDraftBtn').addEventListener('click', () => createDraft(true))

    byId('downloadLibraryBtn').addEventListener('click', downloadLibraryBackup)
    byId('downloadLibraryBackupBtn').addEventListener('click', downloadLibraryBackup)
    const libraryBackupInput = byId<HTMLInputElement>('libraryBackupInput')
    byId('restoreLibraryBtn').addEventListener('click', () => libraryBackupInput.click())
    libraryBackupInput.addEventListener('change', () => {
        const file = libraryBackupInput.files?.[0]
        libraryBackupInput.value = ''
        if (file) restoreLibraryFile(file).catch(noop)
    })

    wireImportExport()
}
