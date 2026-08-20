import {
  draft as currentDraft,
  deleteDraft,
  library,
  persist,
  switchDraft as setCurrentDraft,
} from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { refreshAll } from '@/app/refresh'
import { uid } from '@/shared/uid'
import { blankResume, defaultResume, migrate } from '@/core/state'
import { SAMPLES, sampleIndex } from '@/core/samples'
import { setShareRedraw, shareAction, sharePanel } from './share-panel'
import { draftThumbnail, releaseThumbnails } from './thumbnail'
import { importDocx, importPdf } from '@/import/index'
import { noop } from '@/shared/noop'
import { downloadBlob, downloadText } from '@/shared/download'
import { DOCX_MIME, buildDocx } from '@/interchange/docx'
import { fromJsonResume, isJsonResume, toJsonResume } from '@/interchange/json-resume'
import { openTailorDrawer } from '@/ui/tailor/render-tailor'
import type { Draft, Resume, Uid } from '@/core/types'
import type { ImportResult } from '@/import/types'

type SortKey = 'updated' | 'name'
type Mode = 'grid' | 'list'

const PREFS_KEY = 'papertrail:library-view'

let sortKey: SortKey = 'updated'
let mode: Mode = 'grid'
let deletingId: Uid | null = null
let renamingId: Uid | null = null
let tailoringId: Uid | null = null
let copyTimer: number | undefined
/** The draft that was open when an example was loaded, so Clear can go back to it. */
let returnToId: Uid | null = null

function loadPrefs(): void {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return
    const prefs = JSON.parse(raw) as { sort?: SortKey; mode?: Mode }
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
  byId('libraryDrawer').classList.remove('open')
  byId('libraryBtn').setAttribute('aria-expanded', 'false')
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
    year: diff > 300 * day ? 'numeric' : undefined,
  })}`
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
    maxlength: 120,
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
        }, 4000)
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
    { danger: true },
  )
  if (confirming) button.classList.add('confirming')
  return button
}

function commitTailor(entry: Draft, target: string): void {
  tailoringId = null
  const label = target.trim()
  if (!label) {
    renderLibrary()
    return
  }
  const copy: Draft = {
    id: uid(),
    name: `${entry.name} — ${label}`,
    updated: Date.now(),
    data: cloneResume(entry.data),
    baseId: entry.id,
    target: label,
  }
  library.drafts.push(copy)
  switchDraft(copy.id)
  closeLibrary()
  openTailorDrawer()
}

function tailorField(entry: Draft): HTMLElement {
  const input = el('input', {
    class: 'draft-rename',
    placeholder: 'e.g. Acme — Senior FE',
    'aria-label': 'Job target label',
    maxlength: 120,
  })

  function commit(): void {
    commitTailor(entry, input.value)
  }

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      tailoringId = null
      renderLibrary()
    }
  })
  input.addEventListener('blur', () => {
    if (tailoringId === entry.id) commit()
  })
  queueMicrotask(() => input.focus())
  return input
}

function sampleChip(entry: Draft): HTMLElement | null {
  if (!entry.sample) return null
  return el('span', { class: 'tailor-chip base', text: 'Example — safe to clear' })
}

function baseChip(entry: Draft): HTMLElement | null {
  if (!entry.baseId) return null
  const base = library.drafts.find(candidate => candidate.id === entry.baseId)
  return el('span', {
    class: 'tailor-chip base',
    text: base ? `Tailored from ${base.name || 'Untitled'}` : 'Base draft removed',
  })
}

function cardActions(entry: Draft, isCurrent: boolean): HTMLElement {
  const actions = el('div', { class: 'draft-actions' })

  if (tailoringId === entry.id) {
    actions.appendChild(tailorField(entry))
    return actions
  }

  actions.appendChild(
    iconBtn(IC.edit, 'Rename', () => {
      renamingId = entry.id
      renderLibrary()
    }),
  )

  actions.appendChild(
    iconBtn(IC.copy, 'Duplicate', () => {
      const copy: Draft = {
        id: uid(),
        name: `${entry.name} (copy)`,
        updated: Date.now(),
        data: cloneResume(entry.data),
      }
      library.drafts.push(copy)
      switchDraft(copy.id)
    }),
  )

  actions.appendChild(
    iconBtn(IC.spark, 'Tailor for a job', () => {
      tailoringId = entry.id
      renderLibrary()
    }),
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
      onclick: () => openDraft(entry.id),
    },
    [draftThumbnail(migrate(entry.data))],
  )

  const title =
    renamingId === entry.id
      ? renameField(entry)
      : el('button', {
          class: 'draft-name',
          text: name,
          title: 'Open this draft',
          onclick: () => openDraft(entry.id),
        })

  const meta = el('div', { class: 'draft-meta' }, [
    el('div', { class: 'draft-name-row' }, [
      title,
      isCurrent ? el('span', { class: 'current-tag', text: 'Editing' }) : null,
    ]),
    el('time', {
      text: relativeUpdated(entry.updated),
      datetime: new Date(entry.updated).toISOString(),
    }),
    baseChip(entry),
    sampleChip(entry),
  ])

  return el('article', { class: `draft-card${isCurrent ? ' current' : ''}`, 'data-id': entry.id }, [
    el('div', { class: 'draft-top' }, [open, cardActions(entry, isCurrent)]),
    el('div', { class: 'draft-foot' }, [meta]),
    sharePanel(entry.id, entry.updated),
  ])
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
    sample: sample.key,
  }
  library.drafts.push(created)
  switchDraft(created.id)
}

function cycleSample(): void {
  const current = sampleIndex(currentDraft().sample)
  loadSample((current + 1) % SAMPLES.length)
}

/** Drops the example draft and hands the editor back whatever was open before it. */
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

  const created: Draft = {
    id: uid(),
    name: 'Untitled draft',
    updated: Date.now(),
    data: blankResume(),
  }
  library.drafts.push(created)
  switchDraft(created.id)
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
    .forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)))
  byId('libList').setAttribute('data-mode', mode)
}

export function renderLibrary(): void {
  const count = library.drafts.length
  byId('draftNameLabel').textContent = currentDraft().name
  byId('libCount').textContent = `${count} ${count === 1 ? 'draft' : 'drafts'}`
  syncExampleControls()

  // Typesetting every draft is far too much work to redo on each keystroke, so the grid only
  // draws while it is on screen; opening it always redraws.
  if (!isOpen()) return

  syncControls()
  const libList = byId('libList')
  releaseThumbnails(libList)
  libList.innerHTML = ''
  sortedDrafts().forEach(entry => libList.appendChild(draftCard(entry)))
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

function showImportWarnings(warnings: string[]): void {
  const importNote = byId('importNote')
  importNote.appendChild(el('div', { text: 'Imported. Check these:' }))
  importNote.appendChild(
    el(
      'ul',
      null,
      warnings.map(warning => el('li', { text: warning })),
    ),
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

  const imported: Draft = { id: uid(), name, updated: Date.now(), data: migrate(copy) }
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

  if (importParsed(parsed)) importText.value = ''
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

  importParsed(parsed)
}

type FileReader = (buffer: ArrayBuffer) => Promise<ImportResult>

async function handleFileImport(
  buttonId: string,
  file: File,
  read: FileReader,
  fallbackError: string,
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
      data: result.resume,
    }
    library.drafts.push(imported)
    switchDraft(imported.id)
    if (result.warnings.length) showImportWarnings(result.warnings)
  } catch (err) {
    importError.textContent = err instanceof Error ? err.message : fallbackError
  } finally {
    button.disabled = false
    button.textContent = label
  }
}

function openImportPanel(): void {
  byId('importPanel').hidden = false
  byId('importToggle').setAttribute('aria-expanded', 'true')
}

function closeImportPanel(): void {
  byId('importPanel').hidden = true
  byId('importToggle').setAttribute('aria-expanded', 'false')
}

function createDraft(rename: boolean): void {
  const created: Draft = {
    id: uid(),
    name: 'Untitled draft',
    updated: Date.now(),
    data: blankResume(),
  }
  library.drafts.push(created)
  if (rename) renamingId = created.id
  switchDraft(created.id)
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

const IMPORT_INPUTS: Record<Exclude<ImportKind, 'paste'>, string> = {
  pdf: 'pdfInput',
  docx: 'docxInput',
  json: 'jsonInput',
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
    if (byId('importPanel').hidden) openImportPanel()
    else closeImportPanel()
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

  const exportBtn = byId('exportBtn')
  exportBtn.addEventListener('click', () => {
    const exportWrap = byId('exportWrap')
    const exportText = byId<HTMLTextAreaElement>('exportText')
    exportWrap.hidden = !exportWrap.hidden
    exportBtn.setAttribute('aria-expanded', String(!exportWrap.hidden))
    if (exportWrap.hidden) return
    exportText.value = JSON.stringify(
      { papertrail: 1, name: currentDraft().name, data: currentDraft().data },
      null,
      2,
    )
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
    handleFileImport('docxBtn', file, importDocx, 'That Word file could not be read.').catch(noop)
  })

  const pdfInput = byId<HTMLInputElement>('pdfInput')
  byId('pdfImportBtn').addEventListener('click', () => pdfInput.click())
  pdfInput.addEventListener('change', () => {
    const file = pdfInput.files?.[0]
    pdfInput.value = ''
    if (!file) return
    handleFileImport('pdfImportBtn', file, importPdf, 'That PDF could not be read.').catch(noop)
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
      JSON.stringify({ papertrail: 1, name: entry.name, data: entry.data }, null, 2),
    )
  })

  byId('downloadDocxBtn').addEventListener('click', () => {
    const entry = currentDraft()
    downloadBlob(
      `${slugify(entry.name)}.docx`,
      new Blob([buildDocx(entry.data)], { type: DOCX_MIME }),
    )
  })

  byId('downloadJsonResumeBtn').addEventListener('click', () => {
    const entry = currentDraft()
    downloadText(
      `${slugify(entry.name)}.resume.json`,
      JSON.stringify(toJsonResume(entry.data), null, 2),
    )
  })
}
