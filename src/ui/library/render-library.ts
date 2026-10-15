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
import { getLocale, localeTag, plural, t, type Locale } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { translateImportMessage } from './import-messages'

type SortKey = 'updated' | 'name'
type Mode = 'grid' | 'list'

/** How long a delete stays armed. The drain on `.confirming` is driven off the same value. */
const CONFIRM_WINDOW_MS = 4000

type TemplateOverview = {
    title: MessageKey
    use: MessageKey
    description: MessageKey
}

const TEMPLATE_OVERVIEWS: Record<string, TemplateOverview> = {
    classic: {
        title: 'library.template.classic.title',
        use: 'library.template.classic.use',
        description: 'library.template.classic.description'
    },
    split: {
        title: 'library.template.split.title',
        use: 'library.template.split.use',
        description: 'library.template.split.description'
    },
    ledger: {
        title: 'library.template.ledger.title',
        use: 'library.template.ledger.use',
        description: 'library.template.ledger.description'
    },
    latex: {
        title: 'library.template.latex.title',
        use: 'library.template.latex.use',
        description: 'library.template.latex.description'
    },
    compact: {
        title: 'library.template.compact.title',
        use: 'library.template.compact.use',
        description: 'library.template.compact.description'
    },
    plain: {
        title: 'library.template.plain.title',
        use: 'library.template.plain.use',
        description: 'library.template.plain.description'
    }
}

const PREFS_KEY = 'papertrail:library-view'

let sortKey: SortKey = 'updated'
let mode: Mode = 'grid'
let deletingId: Uid | null = null
let renamingId: Uid | null = null
let copyTimer: number | undefined
let returnToId: Uid | null = null
let labelledLocale: Locale | null = null
let importWarnings: string[] = []

const liveMessages = new Map<string, () => string>()

/** Sets a status line and remembers how to word it, so a language switch can reword it in place. */
function say(id: string, message: (() => string) | null): void {
    if (message) liveMessages.set(id, message)
    else liveMessages.delete(id)
    byId(id).textContent = message?.() ?? ''
}

function relabelMessages(): void {
    const locale = getLocale()
    if (locale === labelledLocale) return
    labelledLocale = locale
    liveMessages.forEach((message, id) => {
        byId(id).textContent = message()
    })
    if (importWarnings.length) showImportWarnings(importWarnings)
}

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

function templatePreview(template: (typeof TEMPLATES)[number]): Resume {
    const resume = defaultResume()
    resume.settings.template = template.key
    return resume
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
    releaseThumbnails(gallery)
    gallery.replaceChildren(
        ...TEMPLATES.map(template => {
            const overview = TEMPLATE_OVERVIEWS[template.key]
            const title = overview ? t(overview.title) : template.label
            return el(
                'button',
                {
                    class: 'template-card',
                    type: 'button',
                    title: overview ? t(overview.description) : '',
                    'aria-label': t('library.useTemplateNamed', { name: title }),
                    onclick: () => createTemplateDraft(template)
                },
                [
                    draftThumbnail(templatePreview(template)),
                    el('span', { class: 'template-card-body' }, [
                        el('span', { class: 'template-card-title', text: title }),
                        el('span', {
                            class: 'template-card-use',
                            text: overview ? t(overview.use) : ''
                        })
                    ])
                ]
            )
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

function fullDate(stamp: number): string {
    return new Date(stamp).toLocaleString(localeTag(), {
        dateStyle: 'medium',
        timeStyle: 'short'
    })
}

function sortedDrafts(): Draft[] {
    const drafts = library.drafts.slice()
    if (sortKey === 'name') {
        const untitled = t('library.untitled')
        return drafts.sort((a, b) => (a.name || untitled).localeCompare(b.name || untitled))
    }
    return drafts.sort((a, b) => b.updated - a.updated)
}

function renameField(entry: Draft): HTMLElement {
    const input = el('input', {
        class: 'draft-rename',
        value: entry.name,
        'aria-label': t('library.draftName'),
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
        confirming ? t('library.confirmDelete') : t('library.delete'),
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
    return el('span', { class: 'sample-chip', text: t('library.sampleChip') })
}

function cardActions(entry: Draft, isCurrent: boolean): HTMLElement {
    const actions = el('div', { class: 'draft-actions' })

    actions.appendChild(
        iconBtn(
            IC.edit,
            t('library.rename'),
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

function draftCard(entry: Draft): HTMLElement {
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
        renamingId === entry.id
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
    button.textContent = index === -1 ? t('library.example') : t('library.nextExample')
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
    renderLibrary()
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
    renderLibrary()
}

function showCopied(): void {
    say('copyState', () => t('library.copied'))
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => say('copyState', null), 2000)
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
    importWarnings = warnings
    const importNote = byId('importNote')
    if (!warnings.length) {
        importNote.replaceChildren()
        return
    }
    const list = el(
        'ul',
        null,
        warnings.map(warning => el('li', { text: translateImportMessage(warning) }))
    )
    if (warnings.length <= 3) {
        importNote.replaceChildren(el('div', { text: t('library.importedCheck') }), list)
        return
    }
    importNote.replaceChildren(
        el('details', { class: 'import-warnings' }, [
            el('summary', {
                text: t('library.importedCheckCount', { count: warnings.length })
            }),
            list
        ])
    )
}

/** Parses a Papertrail export envelope or a raw JSON Resume document into a new draft. */
function importParsed(parsed: unknown): boolean {
    say('importError', null)
    showImportWarnings([])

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
        say('importError', () => t('library.notDraftJson'))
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
    say('importError', null)

    let parsed: unknown
    try {
        parsed = JSON.parse(importText.value)
    } catch {
        say('importError', () => t('library.pasteInvalid'))
        return
    }

    if (!importParsed(parsed)) return
    importText.value = ''
    track('import.paste')
}

async function handleJsonFileImport(file: File): Promise<void> {
    say('importError', null)

    let parsed: unknown
    try {
        parsed = JSON.parse(await file.text())
    } catch {
        say('importError', () => t('library.fileNotJson'))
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
    fallbackError: MessageKey
): Promise<void> {
    const button = byId<HTMLButtonElement>(buttonId)
    const label = button.textContent ?? ''

    say('importError', null)
    showImportWarnings([])
    button.disabled = true
    button.textContent = t('library.reading')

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
        say('importError', () =>
            err instanceof Error ? translateImportMessage(err.message) : t(fallbackError)
        )
    } finally {
        button.disabled = false
        button.textContent = label
    }
}

const PANELS = [
    { panel: 'templatePanel', toggle: 'templateToggle' },
    { panel: 'recoveryPanel', toggle: 'recoveryToggle' }
] as const

/** One panel at a time: stacked open they push the drafts themselves off the screen. */
function closePanelsExcept(keep: string): void {
    PANELS.forEach(({ panel, toggle }) => {
        if (panel === keep) return
        byId(panel).hidden = true
        byId(toggle).setAttribute('aria-expanded', 'false')
    })
    if (keep !== 'importPanel' && !isTransientHidden(byId('importPanel'))) closeImportPanel()
}

function openImportPanel(): void {
    closePanelsExcept('importPanel')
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

/** `/app?example`, the landing page's "See an example": opens a sample draft, then drops the flag. */
export function claimExampleRequest(): boolean {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('example')) return false
    url.searchParams.delete('example')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    cycleSample()
    return true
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
    say('importError', null)
    showImportWarnings([])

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
        say('copyState', null)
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
        handleFileImport('docx', 'docxBtn', file, importDocx, 'library.docxFailed').catch(noop)
    })

    const pdfInput = byId<HTMLInputElement>('pdfInput')
    byId('pdfImportBtn').addEventListener('click', () => pdfInput.click())
    pdfInput.addEventListener('change', () => {
        const file = pdfInput.files?.[0]
        pdfInput.value = ''
        if (!file) return
        handleFileImport('pdf', 'pdfImportBtn', file, importPdf, 'library.pdfFailed').catch(noop)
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
