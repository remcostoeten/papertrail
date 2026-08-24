import { noop } from '@/shared/noop'
import type { ShareEventKind } from '@/core/types'

/**
 * Tells the owner what a reader did with the link. Fire-and-forget on purpose: a blocked
 * or failing request must never stand between a reader and their download.
 */
export function trackShareEvent(token: string, kind: Exclude<ShareEventKind, 'open'>): void {
    const url = `/api/shared/${encodeURIComponent(token)}/event`
    const body = JSON.stringify({ kind })

    if (navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))
        return
    }
    void fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true
    }).catch(noop)
}
