import { track } from '@/analytics/track'
import { t } from '@/i18n/locale'
import { byId } from '@/ui/dom/el'
import { isBusy, withButtonStatus } from '@/ui/dom/button-status'
import { showNotice } from '@/ui/dom/notice'
import { draft, getState } from '@/app/store'
import { fileNameFor } from './photo'
import { downloadPdf, pdfObjectUrl, renderPdf } from './render-pdf'
import { inlineText } from '@/shared/sanitize'

const PREVIEW_URL_TTL = 60_000

export async function exportPdf(): Promise<void> {
    const button = byId<HTMLButtonElement>('pdfBtn')
    if (isBusy(button)) return

    const state = getState()
    const name = draft().name || inlineText(state.personal.name) || 'resume'
    try {
        await withButtonStatus(button, async () => {
            downloadPdf(await renderPdf(state, name), fileNameFor(name))
        })
        track('export.pdf', { template: state.settings.template })
    } catch (e) {
        showNotice(t('library.pdf.exportFailed', { message: (e as Error).message }))
    }
}

export async function previewPdf(): Promise<void> {
    const button = byId<HTMLButtonElement>('pdfPreviewBtn')
    if (isBusy(button)) return

    /* Opened synchronously so the click's popup allowance still applies; the tab is
       navigated once the bytes exist. */
    const tab = window.open('', '_blank')
    if (!tab) {
        showNotice(t('library.pdf.previewBlocked'))
        return
    }

    const state = getState()
    const name = draft().name || inlineText(state.personal.name) || 'resume'
    try {
        await withButtonStatus(button, async () => {
            const url = pdfObjectUrl(await renderPdf(state, name))
            tab.location = url
            setTimeout(() => URL.revokeObjectURL(url), PREVIEW_URL_TTL)
        })
        track('export.pdf-preview', { template: state.settings.template })
    } catch (e) {
        tab.close()
        showNotice(t('library.pdf.previewFailed', { message: (e as Error).message }))
    }
}
