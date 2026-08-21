import '@/styles/share.css'

import { byId } from '@/ui/dom/el'
import { COPY_PARAM } from '@/core/constants'
import { migrate } from '@/core/state'
import { renderPreview } from '@/ui/preview/render-preview'
import { fileNameFor } from '@/pdf/photo'
import { downloadPdf, renderPdf } from '@/pdf/render-pdf'
import { inlineText } from '@/shared/sanitize'
import type { Resume } from '@/core/types'

type SharedResume = {
  name: string
  updated: number
  data: Resume
}

function tokenFromLocation(): string {
  return /^\/s\/([^/]+)/.exec(window.location.pathname)?.[1] ?? ''
}

function fail(message: string): void {
  byId('shareMessage').textContent = message
}

/** The sheet renders with the editor's affordances baked in; a reader should see none of them. */
function stripEditAffordance(): void {
  byId('sheet')
    .querySelectorAll('.r-edit')
    .forEach(node => {
      node.classList.remove('r-edit')
      node.removeAttribute('title')
    })
}

function wireDownload(shared: SharedResume, state: Resume): void {
  const button = byId<HTMLButtonElement>('pdfBtn')
  const label = button.lastChild
  button.hidden = false

  button.addEventListener('click', () => {
    button.disabled = true
    if (label) label.nodeValue = ' Generating… '
    const name = shared.name || inlineText(state.personal.name) || 'resume'

    renderPdf(state, name)
      .then(bytes => {
        downloadPdf(bytes, fileNameFor(name))
        if (label) label.nodeValue = ' Download PDF '
      })
      .catch((e: Error) => {
        if (label) label.nodeValue = ' Download PDF '
        byId('shareState').textContent = `PDF export failed: ${e.message}`
      })
      .finally(() => {
        button.disabled = false
      })
  })
}

/** Sends the reader to the editor, which asks for a sign-in and then adds the resume to their library. */
function wireCopy(token: string): void {
  const button = byId<HTMLButtonElement>('copyBtn')
  button.hidden = false
  button.addEventListener('click', () => {
    window.location.assign(`/?${COPY_PARAM}=${encodeURIComponent(token)}`)
  })
}

/** The page guides are pixel offsets derived from the sheet's width, so a rotation or a
 *  window resize leaves them pointing at the wrong lines until the sheet is laid out again. */
function wireReflow(state: Resume): void {
  let timer: number | undefined
  window.addEventListener('resize', () => {
    if (timer) clearTimeout(timer)
    timer = window.setTimeout(() => {
      renderPreview(state)
      stripEditAffordance()
    }, 150)
  })
}

async function show(): Promise<void> {
  const token = tokenFromLocation()
  if (!token) {
    fail('This link is missing its token.')
    return
  }

  const response = await fetch(`/api/shared/${encodeURIComponent(token)}`)
  if (!response.ok) {
    fail('This link has been turned off, or it never existed.')
    return
  }

  const shared = (await response.json()) as SharedResume
  const state = migrate(shared.data)

  document.title = `${shared.name || 'Resume'} · Papertrail`
  byId('shareName').textContent = shared.name
  byId('shareState').textContent = `Shared ${new Date(shared.updated).toLocaleDateString()}`
  byId('shareMessage').hidden = true
  byId('shareSheetWrap').hidden = false

  renderPreview(state)
  stripEditAffordance()
  wireDownload(shared, state)
  wireCopy(token)
  wireReflow(state)
}

void show().catch(() => fail('Could not load this resume.'))
