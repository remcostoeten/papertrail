import { el } from '@/ui/dom/el'
import { localeTag, plural, t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { shareActivity } from '@/storage/share-api'
import type { ShareEvent, ShareEventKind } from '@/core/types'

const DAY = 24 * 60 * 60 * 1000
const DAYS = 14
const RECENT = 8

const VERB: Record<ShareEventKind, MessageKey> = {
    open: 'library.activity.open',
    download: 'library.activity.download',
    copy: 'library.activity.copy',
    print: 'library.activity.print'
}

const loaded = new Map<string, ShareEvent[]>()
const open = new Set<string>()

export function isActivityOpen(token: string): boolean {
    return open.has(token)
}

export function forgetActivity(token: string): void {
    open.delete(token)
    loaded.delete(token)
}

function countOf(events: ShareEvent[], kind: ShareEventKind): number {
    return events.filter(event => event.kind === kind).length
}

function summary(events: ShareEvent[]): HTMLElement {
    const parts = [
        plural(
            countOf(events, 'open'),
            'library.activity.opens.one',
            'library.activity.opens.other'
        ),
        plural(
            countOf(events, 'download'),
            'library.activity.downloads.one',
            'library.activity.downloads.other'
        ),
        plural(
            countOf(events, 'copy'),
            'library.activity.copies.one',
            'library.activity.copies.other'
        )
    ]
    return el('span', { class: 'share-meta', text: parts.join(' · ') })
}

/**
 * Opens per day for the last fortnight. The log is capped server-side, so this is a picture
 * of recent interest rather than a lifetime total — which is the question the owner is asking.
 */
function bars(events: ShareEvent[], today: number): HTMLElement {
    const buckets = new Array<number>(DAYS).fill(0)
    events.forEach(event => {
        if (event.kind !== 'open') return
        const back = Math.floor((today - event.at) / DAY)
        if (back >= 0 && back < DAYS) buckets[DAYS - 1 - back] = (buckets[DAYS - 1 - back] ?? 0) + 1
    })

    const peak = Math.max(1, ...buckets)
    return el(
        'div',
        { class: 'share-bars', 'aria-hidden': 'true' },
        buckets.map(count => {
            const bar = el('span', { class: 'share-bar', 'data-empty': count === 0 })
            bar.style.height = `${Math.max(2, Math.round((count / peak) * 22))}px`
            return bar
        })
    )
}

function line(event: ShareEvent): HTMLElement {
    const when = new Date(event.at).toLocaleString(localeTag(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
    })
    const where = [event.country, event.referrer].filter(Boolean).join(' · ')
    return el('li', { text: `${t(VERB[event.kind])} · ${when}${where ? ` · ${where}` : ''}` })
}

function body(events: ShareEvent[]): HTMLElement {
    if (!events.length) {
        return el('div', { class: 'share-activity' }, [
            el('span', { class: 'share-meta', text: t('library.activity.empty') })
        ])
    }
    return el('div', { class: 'share-activity' }, [
        summary(events),
        bars(events, Date.now()),
        el('ul', { class: 'share-events' }, events.slice(0, RECENT).map(line))
    ])
}

/** Renders the log if it is open and already in hand; otherwise the fetch redraws the panel. */
export function activityPanel(token: string, redraw: () => void): HTMLElement | null {
    if (!open.has(token)) return null

    const events = loaded.get(token)
    if (events) return body(events)

    void shareActivity(token).then(result => {
        loaded.set(token, result ?? [])
        redraw()
    })
    return el('div', { class: 'share-activity' }, [
        el('span', { class: 'share-meta', text: t('library.activity.loading') })
    ])
}

export function toggleActivity(token: string): void {
    if (open.has(token)) open.delete(token)
    else open.add(token)
}
