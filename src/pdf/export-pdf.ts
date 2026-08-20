import { byId } from '@/ui/dom/el'
import { draft, getState } from '@/app/store'
import { buildPdfDoc } from './build-doc'
import { fetchFontBytes } from './font-assets'
import { createFontSet, familiesFor, loadFamilies } from './fonts'
import { fileNameFor, loadPhoto } from './photo'
import { serializePdf } from './serialize'
import type { PdfMeta } from './serialize'
import type { Resume } from '@/core/types'

const IDLE_LABEL = ' Download PDF '
let labelTimer: number | undefined

function setPdfBtnLabel(text: string): void {
  const label = byId('pdfBtn').lastChild
  if (!label) return
  label.nodeValue = ` ${text} `
  if (labelTimer) clearTimeout(labelTimer)
  labelTimer = window.setTimeout(() => {
    label.nodeValue = IDLE_LABEL
  }, 2500)
}

function download(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function metaFor(state: Resume, name: string): PdfMeta {
  return {
    title: `${state.personal.name || name} — ${state.personal.title || 'Resume'}`.trim(),
    author: state.personal.name || name,
    subject: state.personal.title || 'Resume',
    lang: state.settings.lang || 'en',
    now: Math.floor(Date.now() / 1000),
  }
}

/** Builds the PDF bytes for a resume, loading whichever font families it needs. */
export async function renderPdf(state: Resume, name: string): Promise<Uint8Array> {
  await loadFamilies(familiesFor(state.settings.font), fetchFontBytes)
  const photo = await loadPhoto(state.personal.photo)
  const fonts = createFontSet()
  const doc = buildPdfDoc(state, photo, fonts)
  return serializePdf(doc, photo, metaFor(state, name))
}

export async function exportPdf(): Promise<void> {
  const button = byId<HTMLButtonElement>('pdfBtn')
  button.disabled = true
  setPdfBtnLabel('Generating…')

  const state = getState()
  try {
    const name = draft().name || state.personal.name || 'resume'
    download(await renderPdf(state, name), fileNameFor(name))
    setPdfBtnLabel('Downloaded')
  } catch (e) {
    setPdfBtnLabel('PDF failed')
    byId('saveState').textContent = `PDF export failed: ${(e as Error).message}`
  } finally {
    button.disabled = false
  }
}
