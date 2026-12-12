import { privacyControls, startAnalytics, type PrivacyControls } from '@/analytics/track'
import { onLocaleChange, t } from '@/i18n/locale'
import { startI18n } from '@/i18n/start'
startAnalytics('legal')
startI18n()

/**
 * The privacy page promises a working switch, not a description of one. It ships disabled
 * and is only enabled once the client that backs it is in hand, so the control is never a
 * button that does nothing.
 */
function wireOptOut(
    privacy: PrivacyControls,
    button: HTMLButtonElement,
    status: HTMLElement
): void {
    function paint(): void {
        const off = privacy.isOptedOut()
        button.textContent = t(off ? 'legal.optOut.turnOn' : 'legal.optOut.turnOff')
        button.setAttribute('aria-pressed', String(off))
        status.textContent = t(off ? 'legal.optOut.isOff' : 'legal.optOut.isOn')
    }

    button.addEventListener('click', () => {
        if (privacy.isOptedOut()) privacy.optIn()
        else privacy.optOut()
        paint()
    })

    button.disabled = false
    paint()
    onLocaleChange(paint)
}

function wirePending(button: HTMLButtonElement): () => void {
    function paint(): void {
        if (button.disabled) button.textContent = t('legal.optOut.turnOff')
    }
    paint()
    return onLocaleChange(paint)
}

const toggle = document.getElementById('analyticsOptOut')
const status = document.getElementById('analyticsOptOutState')

if (toggle instanceof HTMLButtonElement && status) {
    const stopPending = wirePending(toggle)
    void privacyControls().then(privacy => {
        if (!privacy) return
        stopPending()
        wireOptOut(privacy, toggle, status)
    })
}
