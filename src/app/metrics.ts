import { byId } from '@/ui/dom/el'
import { refreshPreview } from '@/app/refresh'

const RESIZE_DELAY = 150

/**
 * The app bar, the view tabs and the section navigator stack as sticky layers, and on a
 * narrow screen the bar wraps to a second row. Publishing the measured heights keeps every
 * `top` offset below them correct instead of tracking a constant that drifts.
 */
function publishChromeHeights(): void {
    const root = document.documentElement
    root.style.setProperty('--appbar-h', `${byId('appbar').offsetHeight}px`)
    root.style.setProperty('--tabs-h', `${byId('viewTabs').offsetHeight}px`)
}

export function wireMetrics(): void {
    const observer = new ResizeObserver(publishChromeHeights)
    observer.observe(byId('appbar'))
    observer.observe(byId('viewTabs'))
    publishChromeHeights()

    // The page guides and the fit badge are derived from the sheet's pixel width, so a
    // rotation or a window resize invalidates them until the preview is measured again.
    let timer: number | undefined
    window.addEventListener('resize', () => {
        if (timer) clearTimeout(timer)
        timer = window.setTimeout(refreshPreview, RESIZE_DELAY)
    })
}
