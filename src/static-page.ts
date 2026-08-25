import { startAnalytics } from '@/analytics/track'
import type * as AnalyticsSdk from '@remcostoeten/analytics/browser'

type Privacy = Pick<typeof AnalyticsSdk, 'isOptedOut' | 'optIn' | 'optOut'>

startAnalytics('legal')

/**
 * The privacy page promises a working switch, not a description of one. It ships disabled
 * and is only enabled once the SDK that backs it is in hand, so the control is never a
 * button that does nothing.
 */
function wireOptOut(privacy: Privacy, button: HTMLButtonElement, status: HTMLElement): void {
    function paint(): void {
        const off = privacy.isOptedOut()
        button.textContent = off ? 'Turn analytics back on' : 'Turn analytics off'
        button.setAttribute('aria-pressed', String(off))
        status.textContent = off
            ? 'Analytics is off in this browser, and its stored identifiers were deleted.'
            : 'Analytics is on in this browser.'
    }

    button.addEventListener('click', () => {
        if (privacy.isOptedOut()) privacy.optIn()
        else privacy.optOut()
        paint()
    })

    button.disabled = false
    paint()
}

const toggle = document.getElementById('analyticsOptOut')
const status = document.getElementById('analyticsOptOutState')

if (toggle instanceof HTMLButtonElement && status) {
    void import('@remcostoeten/analytics/browser').then(privacy =>
        wireOptOut(privacy, toggle, status)
    )
}
