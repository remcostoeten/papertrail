import { byId } from '@/ui/dom/el'
import { wirePaperScale } from '@/ui/preview/paper-scale'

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
    wirePaperScale(byId('sheet'))
}
