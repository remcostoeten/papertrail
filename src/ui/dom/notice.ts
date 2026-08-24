import { byId } from './el'

let dismissTimer: number | undefined

export function showNotice(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
    const notice = byId('saveState')
    notice.setAttribute('role', priority === 'assertive' ? 'alert' : 'status')
    notice.setAttribute('aria-live', priority)
    notice.textContent = message
    notice.hidden = false
    if (dismissTimer) window.clearTimeout(dismissTimer)
    dismissTimer = window.setTimeout(() => {
        notice.hidden = true
    }, 5000)
}
