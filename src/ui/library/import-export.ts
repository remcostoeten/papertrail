import { draft as currentDraft, library } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { uid } from '@/shared/uid'
import { defaultResume, migrate } from '@/core/state'
import { importDocx, importPdf } from '@/import/index'
import { noop } from '@/shared/noop'
import { hideTransient, isTransientHidden, showTransient } from '@/ui/dom/motion'
import { downloadBlob, downloadText } from '@/shared/download'
import { DOCX_MIME, buildDocx } from '@/interchange/docx'
import { fromJsonResume, isJsonResume, toJsonResume } from '@/interchange/json-resume'
import { track } from '@/analytics/track'
import type { ProductEvent } from '@/analytics/events'
import type { Draft, Resume } from '@/core/types'
import type { ImportResult } from '@/import/types'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { translateImportMessage } from './import-messages'
import { say, showImportWarnings } from './library-messages'
import { cloneResume, isOpen, switchDraft } from './library-state'

let copyTimer: number | undefined

function slugify(name: string): string {
    const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    return slug || 'resume'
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
export function closePanelsExcept(keep: string): void {
    PANELS.forEach(({ panel, toggle }) => {
        if (panel === keep) return
        byId(panel).hidden = true
        byId(toggle).setAttribute('aria-expanded', 'false')
    })
    if (keep !== 'importPanel' && !isTransientHidden(byId('importPanel'))) closeImportPanel()
}

export function openImportPanel(): void {
    closePanelsExcept('importPanel')
    showTransient(byId('importPanel'))
    byId('importToggle').setAttribute('aria-expanded', 'true')
}

export function closeImportPanel(): void {
    hideTransient(byId('importPanel'))
    byId('importToggle').setAttribute('aria-expanded', 'false')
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

export function wireImportExport(): void {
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
