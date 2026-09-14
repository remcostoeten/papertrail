import { byId, el } from '@/ui/dom/el'
import { buildPdfDoc } from '@/pdf/build-doc'
import { missingCharacters } from '@/pdf/coverage'
import { fetchFontBytes } from '@/pdf/font-assets'
import { PDF_FAMS, createFontSet, familiesFor, loadFamilies } from '@/pdf/fonts'
import { geometryOf } from '@/pdf/page'
import { t } from '@/i18n/locale'
import { noop } from '@/shared/noop'
import { renderTightenOffer } from '@/ui/preview/tighten'
import type { Resume } from '@/core/types'

const EXACT_DELAY = 220
let exactTimer: number | undefined
let generation = 0

type FitListener = (pages: number, pageHeight: number, exact: boolean) => void
let fitListener: FitListener | null = null

/**
 * Reports every page count this module settles on — the DOM estimate first, the real
 * PDF layout moments later. The share viewer builds its page rail from it, so it never
 * has to run its own second layout pass to learn how long the resume is.
 */
export function onFit(listener: FitListener): void {
    fitListener = listener
}

function drawGuides(pages: number, pageHeight: number): void {
    const guides = byId('pageGuides')
    guides.innerHTML = ''
    for (let i = 1; i < pages; i++) {
        const guide = el('div', { class: 'page-guide' }, [
            el('span', { text: t('editor.fit.pageGuide', { number: i + 1 }) })
        ])
        guide.style.top = `${i * pageHeight}px`
        guides.appendChild(guide)
    }
}

function setBadge(pages: number, exact: boolean): void {
    const badge = byId('fitBadge')
    const text = byId('fitBadgeText')
    badge.setAttribute('data-fit', pages <= 1 ? 'ok' : 'warn')
    badge.setAttribute('data-exact', String(exact))
    text.textContent =
        pages <= 1
            ? t('editor.fit.onePage')
            : t('editor.fit.pages', { approx: exact ? '' : '~', count: pages })
    badge.hidden = false
}

function reportMissingGlyphs(state: Resume): void {
    const warning = byId('glyphWarning')
    const fonts = createFontSet()
    const fams = PDF_FAMS[state.settings.font] ?? PDF_FAMS.serif
    const missing = missingCharacters(state, fonts.get(fams.body, 0))

    if (!missing.length) {
        warning.hidden = true
        warning.textContent = ''
        return
    }
    const shown = missing.slice(0, 12).join(' ')
    warning.textContent =
        t('editor.fit.glyphs', { chars: shown }) +
        (missing.length > 12 ? t('editor.fit.glyphsMore', { count: missing.length - 12 }) : '') +
        t('editor.fit.glyphsBlank')
    warning.hidden = false
}

/**
 * Lays the resume out with the real PDF engine to get the page count the exported file
 * will actually have. Debounced, because it runs the full layout pass.
 */
function scheduleExactCount(state: Resume): void {
    if (exactTimer) clearTimeout(exactTimer)
    generation += 1
    const mine = generation

    exactTimer = window.setTimeout(() => {
        loadFamilies(familiesFor(state.settings.font), fetchFontBytes)
            .then(() => {
                if (mine !== generation) return
                const pages = buildPdfDoc(state, null, createFontSet()).pages.length
                setBadge(pages, true)
                renderTightenOffer(state, pages)
                const sheet = byId('sheet')
                const geo = geometryOf(state.settings)
                const pageHeight = sheet.clientWidth * (geo.h / geo.w)
                sheet.style.minHeight = `${pages * pageHeight}px`
                drawGuides(pages, pageHeight)
                reportMissingGlyphs(state)
                fitListener?.(pages, pageHeight, true)
            })
            .catch(noop)
    }, EXACT_DELAY)
}

export function measureFit(state: Resume): void {
    const sheet = byId('sheet')

    requestAnimationFrame(() => {
        const width = sheet.clientWidth
        if (!width) {
            byId('fitBadge').hidden = true
            renderTightenOffer(state, 1)
            return
        }
        const geo = geometryOf(state.settings)
        const pageHeight = width * (geo.h / geo.w)
        sheet.style.minHeight = `${pageHeight}px`

        // An immediate estimate from the rendered DOM, refined moments later by the real layout.
        const estimate = Math.max(1, Math.ceil(sheet.scrollHeight / pageHeight - 0.02))
        setBadge(estimate, false)
        sheet.style.minHeight = `${estimate * pageHeight}px`
        drawGuides(estimate, pageHeight)
        fitListener?.(estimate, pageHeight, false)
        scheduleExactCount(state)
    })
}
