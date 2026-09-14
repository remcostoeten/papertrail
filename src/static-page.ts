import { startAnalytics } from '@/analytics/track'
import { onLocaleChange, t } from '@/i18n/locale'
import { startI18n } from '@/i18n/start'
import type * as AnalyticsSdk from '@remcostoeten/analytics/browser'

type Privacy = Pick<typeof AnalyticsSdk, 'isOptedOut' | 'optIn' | 'optOut'>

startAnalytics('legal')
startI18n()

/**
 * The privacy page promises a working switch, not a description of one. It ships disabled
 * and is only enabled once the SDK that backs it is in hand, so the control is never a
 * button that does nothing.
 */
function wireOptOut(privacy: Privacy, button: HTMLButtonElement, status: HTMLElement): void {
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
    void import('@remcostoeten/analytics/browser').then(privacy => {
        stopPending()
        wireOptOut(privacy, toggle, status)
    })
}
