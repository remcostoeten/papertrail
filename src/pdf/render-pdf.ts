import { buildPdfDoc } from './build-doc'
import { fetchFontBytes } from './font-assets'
import { createFontSet, familiesFor, loadFamilies } from './fonts'
import { loadPhoto } from './photo'
import { serializePdf } from './serialize'
import type { PdfMeta } from './serialize'
import { styleOf } from '@/core/style'
import type { Resume } from '@/core/types'
import { inlineText } from '@/shared/sanitize'

function metaFor(state: Resume, name: string): PdfMeta {
    const author = inlineText(state.personal.name) || name
    const subject = inlineText(state.personal.title) || 'Resume'
    return {
        title: `${author} — ${subject}`.trim(),
        author,
        subject,
        lang: state.settings.lang || 'en',
        now: Math.floor(Date.now() / 1000)
    }
}

/** Builds the PDF bytes for a resume, loading whichever font families it needs. */
export async function renderPdf(state: Resume, name: string): Promise<Uint8Array> {
    await loadFamilies(familiesFor(state.settings.font), fetchFontBytes)
    const photo = styleOf(state.settings.template).photo
        ? await loadPhoto(state.personal.photo)
        : null
    const fonts = createFontSet()
    const doc = buildPdfDoc(state, photo, fonts)
    return serializePdf(doc, photo, metaFor(state, name))
}

/** Callers must revoke the URL themselves once the document no longer needs it. */
export function pdfObjectUrl(bytes: Uint8Array): string {
    const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
    return URL.createObjectURL(blob)
}

export function downloadPdf(bytes: Uint8Array, filename: string): void {
    const url = pdfObjectUrl(bytes)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
}
