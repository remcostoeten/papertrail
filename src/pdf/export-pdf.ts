import { byId } from '@/ui/dom/el'
import { showNotice } from '@/ui/dom/notice'
import { draft, getState } from '@/app/store'
import { fileNameFor } from './photo'
import { downloadPdf, renderPdf } from './render-pdf'
import { inlineText } from '@/shared/sanitize'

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

export async function exportPdf(): Promise<void> {
    const button = byId<HTMLButtonElement>('pdfBtn')
    button.disabled = true
    setPdfBtnLabel('Generating…')

    const state = getState()
    try {
        const name = draft().name || inlineText(state.personal.name) || 'resume'
        downloadPdf(await renderPdf(state, name), fileNameFor(name))
        setPdfBtnLabel('Downloaded')
    } catch (e) {
        setPdfBtnLabel('PDF failed')
        showNotice(`PDF export failed: ${(e as Error).message}`)
    } finally {
        button.disabled = false
    }
}
