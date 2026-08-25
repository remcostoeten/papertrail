import {
    draft as currentDraft,
    deleteDraft,
    library,
    persist,
    replaceLibrary,
    replaceState,
    switchDraft as setCurrentDraft
} from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { refreshAll } from '@/app/refresh'
import { uid } from '@/shared/uid'
import { blankResume, defaultResume, migrate } from '@/core/state'
import { SAMPLES, sampleIndex } from '@/core/samples'
import { TEMPLATES } from '@/core/constants'
import { setShareRedraw, shareAction, sharePanel } from './share-panel'
import { draftThumbnail, releaseThumbnails } from './thumbnail'
import { importDocx, importPdf } from '@/import/index'
import { noop } from '@/shared/noop'
import { hideTransient, isTransientHidden, showTransient } from '@/ui/dom/motion'
import { downloadBlob, downloadText } from '@/shared/download'
import { DOCX_MIME, buildDocx } from '@/interchange/docx'
import { fromJsonResume, isJsonResume, toJsonResume } from '@/interchange/json-resume'
import {
    createNamedRevision,
    recoverableDeletions,
    restoreDeleted,
    restoreRevision,
    revisionsOf
} from '@/core/recovery'
import { createLibraryBackup, parseLibraryBackup } from '@/core/backup'
import { track } from '@/analytics/track'
import type { ProductEvent } from '@/analytics/events'
import type { Draft, Resume, Revision, Uid } from '@/core/types'
import type { ImportResult } from '@/import/types'

type SortKey = 'updated' | 'name'
type Mode = 'grid' | 'list'

/** How long a delete stays armed. The drain on `.confirming` is driven off the same value. */
const CONFIRM_WINDOW_MS = 4000

type TemplateOverview = {
    title: string
    use: string
    description: string
}

const TEMPLATE_OVERVIEWS: Record<string, TemplateOverview> = {
    classic: {
        title: 'Classic',
        use: 'Recommended · Most roles',
        description: 'A balanced single-column resume with familiar, dependable hierarchy.'
    },
    split: {
        title: 'Sidebar',
        use: 'Direct sharing',
        description: 'A distinctive two-column layout for resumes sent straight to a person.'
    },
    ledger: {
        title: 'Modern',
        use: 'Contemporary roles',
        description: 'An editorial layout with a strong masthead and structured section gutter.'
    },
    latex: {
        title: 'Academic',
        use: 'Research & education',
        description: 'A scholarly layout for credentials, publications, grants and detailed work.'
    },
    compact: {
        title: 'Compact',
        use: 'Long work histories',
        description: 'A dense single-column format that fits extensive experience efficiently.'
    },
    plain: {
        title: 'Simple',
        use: 'Application portals · ATS-friendly',
        description: 'A parser-first layout without a photo, columns, chips or colour dependence.'
    }
}

const PREFS_KEY = 'papertrail:library-view'

let sortKey: SortKey = 'updated'
let mode: Mode = 'grid'
let deletingId: Uid | null = null
let renamingId: Uid | null = null
let copyTimer: number | undefined
let returnToId: Uid | null = null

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

function isOpen(): boolean {
    return byId('libraryDrawer').classList.contains('open')
}

function closeLibrary(): void {
    const drawer = byId('libraryDrawer')
    drawer.classList.remove('open')
    drawer.inert = true
    drawer.setAttribute('aria-hidden', 'true')
    byId('libraryBtn').setAttribute('aria-expanded', 'false')
}

function templateThumbnail(template: (typeof TEMPLATES)[number]): HTMLElement {
    const thumbnail = el('div', { class: 'template-card-thumb', 'aria-hidden': 'true' })
    template.thumb.forEach(spec => {
        const accent = spec.startsWith('acc ')
        const line = el('i', { class: accent ? 'accent' : '' })
        line.style.cssText = accent ? spec.slice(4) : spec
        thumbnail.appendChild(line)
    })
    return thumbnail
}

function createTemplateDraft(template: (typeof TEMPLATES)[number]): void {
    const data = blankResume()
    data.settings.template = template.key
    const created: Draft = {
        id: uid(),
        name: `${template.label} resume`,
        updated: Date.now(),
        data
    }
    library.drafts.push(created)
    closeLibrary()
    switchDraft(created.id)
    track('draft.new', { template: template.key })
}

function renderTemplateGallery(): void {
    const gallery = byId('templateGallery')
    gallery.replaceChildren(
        ...TEMPLATES.map(template => {
            const overview = TEMPLATE_OVERVIEWS[template.key]
            return el('article', { class: 'template-card' }, [
                templateThumbnail(template),
                el('div', { class: 'template-card-body' }, [
                    el('span', { class: 'template-card-use', text: overview?.use ?? '' }),
                    el('h4', { text: overview?.title ?? template.label }),
                    el('p', { text: overview?.description ?? '' }),
                    el('button', {
                        class: 'btn small template-card-action',
                        type: 'button',
                        text: 'Use this template',
                        onclick: () => createTemplateDraft(template)
                    })
                ])
            ])
        })
    )
}

function switchDraft(id: Uid): void {
    setCurrentDraft(id)
    refreshAll()
    persist()
}

function openDraft(id: Uid): void {
    closeLibrary()
    if (id !== library.currentId) switchDraft(id)
}

function cloneResume(data: Resume): Resume {
    return JSON.parse(JSON.stringify(data)) as Resume
}

function slugify(name: string): string {
    const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    return slug || 'resume'
}

function relativeUpdated(stamp: number): string {
    const diff = Date.now() - stamp
    const minute = 60_000
    const hour = 60 * minute
    const day = 24 * hour
    if (diff < minute) return 'Updated just now'
    if (diff < hour) return `Updated ${Math.floor(diff / minute)} min ago`
    if (diff < day) return `Updated ${Math.floor(diff / hour)} h ago`
    if (diff < 7 * day) return `Updated ${Math.floor(diff / day)} d ago`
    return `Updated ${new Date(stamp).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: diff > 300 * day ? 'numeric' : undefined
    })}`
}

function fullDate(stamp: number): string {
    return new Date(stamp).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short'
    })
}

function sortedDrafts(): Draft[] {
    const drafts = library.drafts.slice()
    if (sortKey === 'name') {
        return drafts.sort((a, b) => (a.name || 'Untitled').localeCompare(b.name || 'Untitled'))
    }
    return drafts.sort((a, b) => b.updated - a.updated)
}

function renameField(entry: Draft): HTMLElement {
    const input = el('input', {
        class: 'draft-rename',
        value: entry.name,
        'aria-label': 'Draft name',
        maxlength: 120
    })

    function commit(): void {
        renamingId = null
        entry.name = input.value.trim()
        if (entry.id === library.currentId) byId('draftNameLabel').textContent = entry.name
        persist()
        renderLibrary()
    }

    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault()
            commit()
        }
        if (e.key === 'Escape') {
            e.preventDefault()
            renamingId = null
            renderLibrary()
        }
    })
    input.addEventListener('blur', () => {
        if (renamingId === entry.id) commit()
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
        confirming ? 'Click again to delete' : 'Delete',
        () => {
            if (!confirming) {
                deletingId = entry.id
                renderLibrary()
                setTimeout(() => {
                    if (deletingId === entry.id) {
                        deletingId = null
                        renderLibrary()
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
                renderLibrary()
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
    return el('span', { class: 'sample-chip', text: 'Example — safe to clear' })
}

function cardActions(entry: Draft, isCurrent: boolean): HTMLElement {
    const actions = el('div', { class: 'draft-actions' })

    actions.appendChild(
        iconBtn(
            IC.edit,
            'Rename',
            () => {
                renamingId = entry.id
                renderLibrary()
            },
            { name: 'edit' }
        )
    )

    actions.appendChild(
        iconBtn(
            IC.copy,
            'Duplicate',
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

function draftCard(entry: Draft): HTMLElement {
    const isCurrent = entry.id === library.currentId
    const name = entry.name || 'Untitled'

    const open = el(
        'button',
        {
            class: 'draft-open',
            'aria-label': isCurrent ? `Back to ${name}` : `Open ${name}`,
            onclick: () => openDraft(entry.id)
        },
        [draftThumbnail(migrate(entry.data))]
    )

    const title =
        renamingId === entry.id
            ? renameField(entry)
            : el('button', {
                  class: 'draft-name',
                  text: name,
                  title: 'Open this draft',
                  onclick: () => openDraft(entry.id)
              })

    const meta = el('div', { class: 'draft-meta' }, [
        el('div', { class: 'draft-name-row' }, [
            title,
            isCurrent ? el('span', { class: 'current-tag', text: 'Editing' }) : null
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

function loadSample(index: number): void {
    const sample = SAMPLES[index]
    if (!sample) return
    const entry = currentDraft()

    if (entry.sample) {
        entry.name = sample.label
        entry.sample = sample.key
        entry.data = sample.build()
        switchDraft(entry.id)
        return
    }

    returnToId = entry.id
    const created: Draft = {
        id: uid(),
        name: sample.label,
        updated: Date.now(),
        data: sample.build(),
        sample: sample.key
    }
    library.drafts.push(created)
    switchDraft(created.id)
}

function cycleSample(): void {
    const current = sampleIndex(currentDraft().sample)
    loadSample((current + 1) % SAMPLES.length)
    track('draft.example')
}

function clearSample(): void {
    const entry = currentDraft()
    if (!entry.sample) return
    deleteDraft(entry.id)

    const back = library.drafts.find(candidate => candidate.id === returnToId) ?? library.drafts[0]
    returnToId = null
    if (back) {
        switchDraft(back.id)
        return
    }

    createDraft(false)
}

function syncExampleControls(): void {
    const button = byId('exampleBtn')
    const index = sampleIndex(currentDraft().sample)
    const next = SAMPLES[(index + 1) % SAMPLES.length]
    button.textContent = index === -1 ? 'Example' : 'Next example'
    if (next) button.dataset.tip = next.blurb
    byId('clearExampleBtn').hidden = index === -1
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
    byId('libCount').textContent = `${count} ${count === 1 ? 'draft' : 'drafts'}`
    renderTemplateGallery()
    syncExampleControls()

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
            el('strong', { text: revision.label || 'Automatic checkpoint' }),
            el('time', {
                text: fullDate(revision.at),
                datetime: new Date(revision.at).toISOString()
            })
        ]),
        el('button', {
            type: 'button',
            class: 'btn small ghost',
            text: 'Restore',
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
        el('h4', { text: `History — ${entry.name || 'Untitled'}` }),
        revisions.length
            ? el('ul', {}, revisions.map(revisionRow))
            : el('p', {
                  class: 'recovery-empty',
                  text: 'No checkpoints yet. One is saved automatically as you continue editing.'
              })
    ])
}

function restoreTrash(id: Uid): void {
    const restored = restoreDeleted(library, id, Date.now())
    if (!restored) return
    setCurrentDraft(restored.id)
    persist()
    refreshAll()
    renderLibrary()
}

function trashRecoveryGroup(): HTMLElement {
    const deleted = recoverableDeletions(library)
        .slice()
        .sort((a, b) => b.at - a.at)
    return el('section', { class: 'recovery-group' }, [
        el('h4', { text: `Recently deleted${deleted.length ? ` (${deleted.length})` : ''}` }),
        deleted.length
            ? el(
                  'ul',
                  {},
                  deleted.map(stone =>
                      el('li', { class: 'recovery-row' }, [
                          el('div', {}, [
                              el('strong', { text: stone.draft?.name || 'Untitled' }),
                              el('time', {
                                  text: `Deleted ${fullDate(stone.at)}`,
                                  datetime: new Date(stone.at).toISOString()
                              })
                          ]),
                          el('button', {
                              type: 'button',
                              class: 'btn small ghost',
                              text: 'Recover',
                              onclick: () => restoreTrash(stone.id)
                          })
                      ])
                  )
              )
            : el('p', { class: 'recovery-empty', text: 'Deleted drafts will be recoverable here.' })
    ])
}

function renderRecovery(): void {
    byId('recoveryBody').replaceChildren(historyRecoveryGroup(), trashRecoveryGroup())
}

function downloadLibraryBackup(): void {
    const stamp = new Date().toISOString().slice(0, 10)
    downloadText(
        `papertrail-library-${stamp}.json`,
        JSON.stringify(createLibraryBackup(library), null, 2)
    )
}

async function restoreLibraryFile(file: File): Promise<void> {
    const error = byId('recoveryError')
    const status = byId('recoveryState')
    error.textContent = ''
    status.textContent = ''

    let parsed: unknown
    try {
        parsed = JSON.parse(await file.text()) as unknown
    } catch {
        error.textContent = 'That file is not valid JSON.'
        return
    }

    const restored = parseLibraryBackup(parsed)
    if (!restored) {
        error.textContent = 'That file is not a complete Papertrail library backup.'
        return
    }
    if (!window.confirm('Replace this library with the selected backup?')) return

    try {
        replaceLibrary(restored)
    } catch {
        error.textContent = 'The backup is too large to store in this browser.'
        return
    }
    refreshAll()
    status.textContent = `Restored ${restored.drafts.length} ${restored.drafts.length === 1 ? 'draft' : 'drafts'}.`
    renderLibrary()
}

function showCopied(): void {
    const copyState = byId('copyState')
    copyState.textContent = 'Copied'
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
        copyState.textContent = ''
    }, 2000)
}

function copyExportFallback(): void {
    const exportText = byId<HTMLTextAreaElement>('exportText')
    exportText.select()
    document.execCommand('copy')
    showCopied()
}

type ImportEnvelope = {
    papertrail?: number
    name?: string
    data?: Resume
}

function draftExport(entry: Draft): ImportEnvelope {
    return {
        papertrail: 1,
        name: entry.name,
        data: entry.data
    }
}

function showImportWarnings(warnings: string[]): void {
    const importNote = byId('importNote')
    importNote.appendChild(el('div', { text: 'Imported. Check these:' }))
    importNote.appendChild(
        el(
            'ul',
            null,
            warnings.map(warning => el('li', { text: warning }))
        )
    )
}

/** Parses a Papertrail export envelope or a raw JSON Resume document into a new draft. */
function importParsed(parsed: unknown): boolean {
    const importError = byId('importError')
    const importNote = byId('importNote')
    importError.textContent = ''
    importNote.textContent = ''

    if (isJsonResume(parsed)) {
        const { data, notes } = fromJsonResume(parsed)
        const basicsName = data.personal.name
        const name = basicsName ? `${basicsName} (JSON Resume)` : 'JSON Resume import'
        const imported: Draft = { id: uid(), name, updated: Date.now(), data }
        library.drafts.push(imported)
        switchDraft(imported.id)
        if (notes.length) showImportWarnings(notes)
        return true
    }

    let name = 'Imported draft'
    let data = parsed as Resume | undefined
    const envelope = parsed as ImportEnvelope | null

    if (envelope?.papertrail && envelope.data) {
        data = envelope.data
        if (envelope.name) name = envelope.name
    }

    if (!data || typeof data !== 'object' || !data.personal || !data.sections) {
        importError.textContent =
            'This JSON is not a Papertrail draft or a JSON Resume document: it needs either "personal" and "sections", or "basics".'
        return false
    }

    const copy = cloneResume(data)
    if (!copy.settings) copy.settings = defaultResume().settings

    const imported: Draft = {
        id: uid(),
        name,
        updated: Date.now(),
        data: migrate(copy)
    }
    library.drafts.push(imported)
    switchDraft(imported.id)
    return true
}

function handleImport(): void {
    const importText = byId<HTMLTextAreaElement>('importText')
    const importError = byId('importError')
    importError.textContent = ''

    let parsed: unknown
    try {
        parsed = JSON.parse(importText.value)
    } catch {
        importError.textContent =
            'That doesn’t look like valid JSON. Paste the full export, including the braces.'
        return
    }

    if (!importParsed(parsed)) return
    importText.value = ''
    track('import.paste')
}

async function handleJsonFileImport(file: File): Promise<void> {
    const importError = byId('importError')
    importError.textContent = ''

    let parsed: unknown
    try {
        parsed = JSON.parse(await file.text())
    } catch {
        importError.textContent = 'That file is not valid JSON.'
        return
    }

    if (importParsed(parsed)) track('import.json')
}

type FileReader = (buffer: ArrayBuffer) => Promise<ImportResult>

async function handleFileImport(
    kind: BinaryImportKind,
    buttonId: string,
    file: File,
    read: FileReader,
    fallbackError: string
): Promise<void> {
    const importError = byId('importError')
    const importNote = byId('importNote')
    const button = byId<HTMLButtonElement>(buttonId)
    const label = button.textContent ?? ''

    importError.textContent = ''
    importNote.textContent = ''
    button.disabled = true
    button.textContent = 'Reading…'

    try {
        const result = await read(await file.arrayBuffer())
        const imported: Draft = {
            id: uid(),
            name: result.name,
            updated: Date.now(),
            data: result.resume
        }
        library.drafts.push(imported)
        switchDraft(imported.id)
        if (result.warnings.length) showImportWarnings(result.warnings)
        track(IMPORT_EVENTS[kind], { warnings: result.warnings.length })
    } catch (err) {
        importError.textContent = err instanceof Error ? err.message : fallbackError
    } finally {
        button.disabled = false
        button.textContent = label
    }
}

function openImportPanel(): void {
    showTransient(byId('importPanel'))
    byId('importToggle').setAttribute('aria-expanded', 'true')
}

function closeImportPanel(): void {
    hideTransient(byId('importPanel'))
    byId('importToggle').setAttribute('aria-expanded', 'false')
}

function createDraft(rename: boolean): void {
    const created: Draft = {
        id: uid(),
        name: 'Untitled draft',
        updated: Date.now(),
        data: blankResume()
    }
    library.drafts.push(created)
    if (rename) renamingId = created.id
    switchDraft(created.id)
    track('draft.new')
}

/** A blank draft, straight into the editor — the app bar's entry point. */
export function newDraft(): void {
    closeLibrary()
    createDraft(false)
}

export function loadNextExample(): void {
    closeLibrary()
    cycleSample()
}

export type ImportKind = 'pdf' | 'docx' | 'json' | 'paste'

/** The kinds read as bytes by a parser, rather than parsed as JSON in the page. */
type BinaryImportKind = 'pdf' | 'docx'

const IMPORT_INPUTS: Record<Exclude<ImportKind, 'paste'>, string> = {
    pdf: 'pdfInput',
    docx: 'docxInput',
    json: 'jsonInput'
}

/** JSON is not here: it never reaches `handleFileImport`, it is parsed in the page. */
const IMPORT_EVENTS: Record<BinaryImportKind, ProductEvent> = {
    pdf: 'import.pdf',
    docx: 'import.docx'
}

/**
 * Starts an import from outside the drafts view. The panel is opened first because every
 * error and every "check these" note the mapper produces is rendered inside it — running
 * the picker over a closed panel would swallow the result.
 */
export function startImport(kind: ImportKind): void {
    if (!isOpen()) byId('libraryBtn').click()
    openImportPanel()
    byId('importError').textContent = ''
    byId('importNote').textContent = ''

    if (kind === 'paste') {
        byId<HTMLTextAreaElement>('importText').focus()
        return
    }
    byId<HTMLInputElement>(IMPORT_INPUTS[kind]).click()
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
        panel.hidden = !panel.hidden
        byId('templateToggle').setAttribute('aria-expanded', String(!panel.hidden))
        if (!panel.hidden) panel.querySelector<HTMLButtonElement>('button')?.focus()
    })
    byId('recoveryToggle').addEventListener('click', () => {
        const panel = byId('recoveryPanel')
        panel.hidden = !panel.hidden
        byId('recoveryToggle').setAttribute('aria-expanded', String(!panel.hidden))
        if (!panel.hidden) renderRecovery()
    })
    byId('checkpointBtn').addEventListener('click', () => {
        const label = window.prompt('Checkpoint name', 'Manual checkpoint')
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

    const exportBtn = byId('exportBtn')
    exportBtn.addEventListener('click', () => {
        const exportWrap = byId('exportWrap')
        const exportText = byId<HTMLTextAreaElement>('exportText')
        const open = isTransientHidden(exportWrap)
        if (open) showTransient(exportWrap)
        else hideTransient(exportWrap)
        exportBtn.setAttribute('aria-expanded', String(open))
        if (!open) return
        exportText.value = JSON.stringify(draftExport(currentDraft()), null, 2)
        byId('copyState').textContent = ''
    })

    byId('copyExportBtn').addEventListener('click', () => {
        const exportText = byId<HTMLTextAreaElement>('exportText')
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(exportText.value).then(showCopied, copyExportFallback)
        } else {
            copyExportFallback()
        }
    })

    byId('importBtn').addEventListener('click', handleImport)

    const docxInput = byId<HTMLInputElement>('docxInput')
    byId('docxBtn').addEventListener('click', () => docxInput.click())
    docxInput.addEventListener('change', () => {
        const file = docxInput.files?.[0]
        docxInput.value = ''
        if (!file) return
        handleFileImport(
            'docx',
            'docxBtn',
            file,
            importDocx,
            'That Word file could not be read.'
        ).catch(noop)
    })

    const pdfInput = byId<HTMLInputElement>('pdfInput')
    byId('pdfImportBtn').addEventListener('click', () => pdfInput.click())
    pdfInput.addEventListener('change', () => {
        const file = pdfInput.files?.[0]
        pdfInput.value = ''
        if (!file) return
        handleFileImport(
            'pdf',
            'pdfImportBtn',
            file,
            importPdf,
            'That PDF could not be read.'
        ).catch(noop)
    })

    const jsonInput = byId<HTMLInputElement>('jsonInput')
    byId('jsonBtn').addEventListener('click', () => jsonInput.click())
    jsonInput.addEventListener('change', () => {
        const file = jsonInput.files?.[0]
        jsonInput.value = ''
        if (file) handleJsonFileImport(file).catch(noop)
    })

    byId('downloadJsonBtn').addEventListener('click', () => {
        const entry = currentDraft()
        downloadText(
            `${slugify(entry.name)}.papertrail.json`,
            JSON.stringify(draftExport(entry), null, 2)
        )
        track('export.json')
    })

    byId('downloadDocxBtn').addEventListener('click', () => {
        const entry = currentDraft()
        downloadBlob(
            `${slugify(entry.name)}.docx`,
            new Blob([buildDocx(entry.data)], { type: DOCX_MIME })
        )
        track('export.docx', { template: entry.data.settings.template })
    })

    byId('downloadJsonResumeBtn').addEventListener('click', () => {
        const entry = currentDraft()
        downloadText(
            `${slugify(entry.name)}.resume.json`,
            JSON.stringify(toJsonResume(entry.data), null, 2)
        )
        track('export.json-resume')
    })
}
