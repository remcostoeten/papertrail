import { byId } from '@/dom/el'
import { draft, getState } from '@/app'
import { buildPdfDoc } from './build-doc'
import { latin1Bytes } from './encoding'
import { fileNameFor, loadPhoto } from './photo'
import { serializePdf } from './serialize'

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

function download(bytes: Uint8Array<ArrayBuffer>, filename: string): void {
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export async function exportPdf(): Promise<void> {
  const button = byId<HTMLButtonElement>('pdfBtn')
  button.disabled = true
  setPdfBtnLabel('Generating…')

  const state = getState()
  try {
    const photo = await loadPhoto(state.personal.photo)
    const name = draft().name || state.personal.name || 'resume'
    const doc = buildPdfDoc(state, photo)
    download(latin1Bytes(serializePdf(doc, photo, name)), fileNameFor(name))
    setPdfBtnLabel('Downloaded')
  } catch (e) {
    setPdfBtnLabel('PDF failed')
    byId('saveState').textContent = `PDF export failed: ${(e as Error).message}`
  } finally {
    button.disabled = false
  }
}
