import { el } from '@/ui/dom/el'
import { renderSheet } from '@/ui/preview/render-preview'
import type { Resume } from '@/core/types'

/** The width a sheet is typeset at before it is scaled down into a card. */
export const THUMB_SHEET_WIDTH = 820

let observer: ResizeObserver | null = null

function fitThumb(thumb: HTMLElement): void {
    const scale = thumb.clientWidth / THUMB_SHEET_WIDTH
    thumb.style.setProperty('--thumb-scale', String(scale))
}

function observerFor(): ResizeObserver | null {
    if (typeof ResizeObserver === 'undefined') return null
    if (!observer) {
        observer = new ResizeObserver(entries => {
            entries.forEach(entry => fitThumb(entry.target as HTMLElement))
        })
    }
    return observer
}

/**
 * A miniature of the real typeset page: the same renderer, scaled to the card it sits in,
 * so the gallery shows what the PDF will look like rather than a placeholder.
 */
export function draftThumbnail(resume: Resume): HTMLElement {
    const sheet = el('article', { class: 'sheet thumb-sheet', 'aria-hidden': 'true' })
    renderSheet(sheet, resume)
    const thumb = el('div', { class: 'draft-thumb' }, [sheet])
    observerFor()?.observe(thumb)
    return thumb
}

export function releaseThumbnails(root: Element): void {
    if (!observer) return
    root.querySelectorAll('.draft-thumb').forEach(thumb => observer?.unobserve(thumb))
}
