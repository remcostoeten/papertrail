import { byId } from './el'
import { hideTransient, isTransientHidden, showTransient } from './motion'

const DISMISS_MS = 5000

let dismissTimer: number | undefined

export function showNotice(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
    const notice = byId('saveState')
    notice.setAttribute('role', priority === 'assertive' ? 'alert' : 'status')
    notice.setAttribute('aria-live', priority)
    // `showTransient` clears `aria-hidden`; the text has to land after that or the live
    // region is still out of the accessibility tree when it changes and never announces.
    if (isTransientHidden(notice)) showTransient(notice)
    notice.textContent = message
    if (dismissTimer) window.clearTimeout(dismissTimer)
    dismissTimer = window.setTimeout(() => hideTransient(notice), DISMISS_MS)
}
