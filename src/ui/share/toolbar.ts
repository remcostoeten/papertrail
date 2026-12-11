import { byId, el } from '@/ui/dom/el'
import { IC, iconBtn } from '@/ui/dom/icons'
import { noop } from '@/shared/noop'
import { measureFit, onFit } from '@/ui/preview/measure-fit'
import { paperScale } from '@/ui/preview/paper-scale'
import { onLocaleChange, t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import type { Resume } from '@/core/types'

const ZOOM_KEY = 'papertrail.share.zoom'
const BASE_WIDTH = 820
const STEPS = [0.7, 0.85, 1, 1.25, 1.5, 2] as const
const DEFAULT_STEP = 2

type Pager = {
    pages: number
    pageHeight: number
    current: number
}

const pager: Pager = { pages: 1, pageHeight: 0, current: 1 }

let step = DEFAULT_STEP
let label: HTMLElement
let pageLabel: HTMLElement
let prevBtn: HTMLButtonElement
let nextBtn: HTMLButtonElement
let group: HTMLElement
let onDownload: () => void = noop

/** The share page carries no tooltip layer, so `data-tip` would be inert — a native title isn't. */
function tool(path: string, key: MessageKey, handler: () => void): HTMLButtonElement {
    const name = t(key)
    const button = iconBtn(path, name, handler)
    button.title = name
    button.dataset.i18nAttr = `aria-label:${key}; data-tip:${key}; title:${key}`
    return button
}

function readStep(): number {
    try {
        const stored = localStorage.getItem(ZOOM_KEY)
        const index = stored === null ? -1 : Number(stored)
        return STEPS[index] === undefined ? DEFAULT_STEP : index
    } catch {
        return DEFAULT_STEP
    }
}

function storeStep(): void {
    try {
        localStorage.setItem(ZOOM_KEY, String(step))
    } catch {
        noop()
    }
}

/**
 * The sheet keeps its paper layout and is scaled to the wrapper's width, so widening the
 * wrapper _is_ the zoom: the line breaks stay the exported page's at every step.
 */
function applyZoom(state: Resume): void {
    const factor = STEPS[step] ?? 1
    document.body.style.setProperty('--share-width', `${Math.round(BASE_WIDTH * factor)}px`)
    label.textContent = `${Math.round(factor * 100)}%`
    measureFit(state)
}

function setStep(next: number, state: Resume): void {
    const clamped = Math.min(STEPS.length - 1, Math.max(0, next))
    if (clamped === step) return
    step = clamped
    storeStep()
    applyZoom(state)
}

function sheetTop(): number {
    return byId('sheet').getBoundingClientRect().top + window.scrollY
}

function pageOnScreen(): number {
    return pager.pageHeight * paperScale()
}

function goToPage(page: number): void {
    const target = Math.min(pager.pages, Math.max(1, page))
    window.scrollTo({ top: sheetTop() + (target - 1) * pageOnScreen() - 16, behavior: 'smooth' })
}

function paintPager(): void {
    group.hidden = pager.pages < 2
    pageLabel.textContent = t('share.pageOf', { current: pager.current, pages: pager.pages })
    prevBtn.disabled = pager.current <= 1
    nextBtn.disabled = pager.current >= pager.pages
}

function trackScroll(): void {
    if (!pager.pageHeight || pager.pages < 2) return
    const into = window.scrollY + window.innerHeight / 3 - sheetTop()
    const page = Math.min(pager.pages, Math.max(1, Math.floor(into / pageOnScreen()) + 1))
    if (page === pager.current) return
    pager.current = page
    paintPager()
}

function zoomGroup(state: Resume): HTMLElement {
    label = el('span', { class: 'share-zoom-label', role: 'status' })
    return el('div', { class: 'share-tool-group' }, [
        tool(IC.minus, 'share.zoomOut', () => setStep(step - 1, state)),
        label,
        tool(IC.plus, 'share.zoomIn', () => setStep(step + 1, state))
    ])
}

function pagerGroup(): HTMLElement {
    pageLabel = el('span', { class: 'share-page-label', role: 'status' })
    prevBtn = tool(IC.up, 'share.previousPage', () => goToPage(pager.current - 1))
    nextBtn = tool(IC.down, 'share.nextPage', () => goToPage(pager.current + 1))
    group = el('div', { class: 'share-tool-group', hidden: true }, [prevBtn, pageLabel, nextBtn])
    return group
}

function handleKey(e: KeyboardEvent, state: Resume): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key
    if (key === 'j') goToPage(pager.current + 1)
    else if (key === 'k') goToPage(pager.current - 1)
    else if (key === '+' || key === '=') setStep(step + 1, state)
    else if (key === '-') setStep(step - 1, state)
    else if (key === '0') setStep(DEFAULT_STEP, state)
    else if (key === 'p') window.print()
    else if (key === 'd') onDownload()
    else return
    e.preventDefault()
}

/**
 * The controls stick just under the app bar, which wraps to a second row on a phone, so the
 * offset is measured rather than assumed.
 */
function publishAppbarHeight(): void {
    const appbar = byId('appbar')
    function publish(): void {
        document.documentElement.style.setProperty('--appbar-h', `${appbar.offsetHeight}px`)
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(publish).observe(appbar)
    publish()
}

/**
 * Builds the reader's controls and keeps them in step with the layout. `onFit` fires twice
 * per render — the rough DOM estimate, then the real PDF page count — and both are welcome:
 * the rail appears immediately and corrects itself a moment later.
 */
export function wireShareToolbar(state: Resume, download: () => void): void {
    onDownload = download
    step = readStep()
    publishAppbarHeight()

    const bar = byId('shareTools')
    bar.appendChild(pagerGroup())
    bar.appendChild(zoomGroup(state))
    bar.appendChild(
        el('div', { class: 'share-tool-group' }, [
            tool(IC.printer, 'share.print', () => window.print())
        ])
    )
    bar.hidden = false

    onFit((pages, pageHeight) => {
        pager.pages = pages
        pager.pageHeight = pageHeight
        pager.current = Math.min(pager.current, pages)
        paintPager()
        trackScroll()
    })

    applyZoom(state)
    onLocaleChange(paintPager)
    window.addEventListener('scroll', trackScroll, { passive: true })
    window.addEventListener('keydown', e => handleKey(e, state))
}
