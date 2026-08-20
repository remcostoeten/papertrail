import {
  draft as currentDraft,
  deleteDraft,
  library,
  persist,
  switchDraft as setCurrentDraft,
} from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { refreshAll } from '@/app/refresh'
import { uid } from '@/shared/uid'
import { blankResume, defaultResume, migrate } from '@/core/state'
import { setShareRedraw, shareAction, sharePanel } from './share-panel'
import { importDocx } from '@/import/index'
import { noop } from '@/shared/noop'
import type { Draft, Resume } from '@/core/types'

let deletingId: string | null = null
let copyTimer: number | undefined

function switchDraft(id: string): void {
  setCurrentDraft(id)
  refreshAll()
  persist()
}

export function renderLibrary(): void {
  const libList = byId('libList')
  const draftNameInput = byId<HTMLInputElement>('draftNameInput')
  const draftNameLabel = byId('draftNameLabel')

  draftNameInput.value = currentDraft().name
  draftNameLabel.textContent = currentDraft().name
  libList.innerHTML = ''

  library.drafts
    .slice()
    .sort((a, b) => b.updated - a.updated)
    .forEach(entry => {
      const isCurrent = entry.id === library.currentId
      const actions = el('div', { class: 'lib-actions' })

      if (!isCurrent) {
        actions.appendChild(
          el('button', { class: 'btn small', text: 'Open', onclick: () => switchDraft(entry.id) }),
        )
      }

      actions.appendChild(
        el('button', {
          class: 'btn small',
          text: 'Duplicate',
          onclick: () => {
            const copy: Draft = {
              id: uid(),
              name: `${entry.name} (copy)`,
              updated: Date.now(),
              data: JSON.parse(JSON.stringify(entry.data)) as Resume,
            }
            library.drafts.push(copy)
            switchDraft(copy.id)
          },
        }),
      )

      if (library.drafts.length > 1) {
        actions.appendChild(
          el('button', {
            class: 'btn small ghost danger-text',
            text: deletingId === entry.id ? 'Really delete?' : 'Delete',
            onclick: () => {
              if (deletingId !== entry.id) {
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
          }),
        )
      }

      const startShare = shareAction(entry.id)
      if (startShare) actions.appendChild(startShare)

      libList.appendChild(
        el('div', { class: `lib-item${isCurrent ? ' current' : ''}` }, [
          el('div', { class: 'lib-top' }, [
            el('strong', { text: entry.name || 'Untitled' }),
            el('time', {
              text: new Date(entry.updated).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              }),
            }),
          ]),
          isCurrent ? el('span', { class: 'current-tag', text: 'Currently editing' }) : null,
          actions,
          sharePanel(entry.id, entry.updated),
        ]),
      )
    })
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

  let name = 'Imported draft'
  let data = parsed as Resume | undefined
  const envelope = parsed as ImportEnvelope | null

  if (envelope?.papertrail && envelope.data) {
    data = envelope.data
    if (envelope.name) name = envelope.name
  }

  if (!data || typeof data !== 'object' || !data.personal || !data.sections) {
    importError.textContent =
      'This JSON is not a Papertrail draft: it needs "personal" and "sections".'
    return
  }

  const copy = JSON.parse(JSON.stringify(data)) as Resume
  if (!copy.settings) copy.settings = defaultResume().settings

  const imported: Draft = { id: uid(), name, updated: Date.now(), data: migrate(copy) }
  library.drafts.push(imported)
  importText.value = ''
  switchDraft(imported.id)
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

async function handleDocxImport(file: File): Promise<void> {
  const importError = byId('importError')
  const importNote = byId('importNote')
  const docxBtn = byId<HTMLButtonElement>('docxBtn')
  const label = docxBtn.textContent ?? ''

  importError.textContent = ''
  importNote.textContent = ''
  docxBtn.disabled = true
  docxBtn.textContent = 'Reading…'

  try {
    const result = await importDocx(await file.arrayBuffer())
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
    importError.textContent =
      err instanceof Error ? err.message : 'That Word file could not be read.'
  } finally {
    docxBtn.disabled = false
    docxBtn.textContent = label
  }
}

export function wireLibrary(): void {
  setShareRedraw(renderLibrary)
  const draftNameInput = byId<HTMLInputElement>('draftNameInput')
  const draftNameLabel = byId('draftNameLabel')
  const libList = byId('libList')

  // Edits elsewhere only call persist(), so the list would still show the timestamps and
  // share state it was last drawn with. Redraw as the drawer opens.
  byId('libraryBtn').addEventListener('click', () => renderLibrary())

  draftNameInput.addEventListener('input', e => {
    const value = (e.target as HTMLInputElement).value
    currentDraft().name = value
    draftNameLabel.textContent = value
    libList.querySelectorAll('.lib-item.current strong').forEach(node => {
      node.textContent = value || 'Untitled'
    })
    persist()
  })

  byId('newDraftBtn').addEventListener('click', () => {
    const created: Draft = {
      id: uid(),
      name: 'Untitled draft',
      updated: Date.now(),
      data: blankResume(),
    }
    library.drafts.push(created)
    switchDraft(created.id)
    draftNameInput.focus()
    draftNameInput.select()
  })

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
    if (file) handleDocxImport(file).catch(noop)
  })
}
