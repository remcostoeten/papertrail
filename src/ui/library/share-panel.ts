import { track } from '@/analytics/track'
import { localeTag, t } from '@/i18n/locale'
import { el } from '@/ui/dom/el'
import { enterTransient } from '@/ui/dom/motion'
import { showNotice } from '@/ui/dom/notice'
import { IC, iconBtn } from '@/ui/dom/icons'
import { isSignedIn } from '@/storage/account-sync'
import {
    createShare,
    listShares,
    refreshShare,
    relabelShare,
    revokeShare,
    shareUrl
} from '@/storage/share-api'
import {
    activityPanel,
    forgetActivity,
    isActivityOpen,
    toggleActivity
} from '@/ui/library/share-activity'
import type { Share, Uid } from '@/core/types'

let shares: Share[] = []
let busyDraftId: Uid | null = null
let revokingToken: string | null = null
let enteringDraftId: Uid | null = null
function ignore(): void {}

let redraw: () => void = ignore

export function setShareRedraw(next: () => void): void {
    redraw = next
}

export function shareFor(draftId: Uid): Share | undefined {
    return shares.find(entry => entry.draftId === draftId)
}

/** Pulled once per sign-in; every mutation below folds its result into the same list. */
export async function loadShares(): Promise<void> {
    shares = isSignedIn() ? await listShares() : []
    redraw()
}

export function forgetShares(): void {
    shares = []
}

function failed(message: string): void {
    showNotice(message, 'assertive')
}

function replaceShare(next: Share): void {
    shares = [next, ...shares.filter(entry => entry.token !== next.token)]
}

async function run(draftId: Uid, work: () => Promise<void>): Promise<void> {
    busyDraftId = draftId
    redraw()
    try {
        await work()
    } finally {
        busyDraftId = null
        redraw()
    }
}

function copyLink(input: HTMLInputElement, status: HTMLElement): void {
    if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(input.value).then(() => {
            status.textContent = t('library.copied')
        })
        return
    }
    input.select()
    document.execCommand('copy')
    status.textContent = t('library.copied')
}

function viewsLine(share: Share): string {
    if (!share.lastViewed) return t('library.share.notOpened')
    const opened =
        share.views === 1
            ? t('library.share.openedOnce')
            : t('library.share.openedTimes', { count: share.views })
    return t('library.share.lastOpened', {
        opened,
        date: new Date(share.lastViewed).toLocaleDateString(localeTag())
    })
}

function stale(share: Share, draftUpdated: number): boolean {
    return draftUpdated > share.updated
}

/**
 * A private label so a list of links still means something a month later. Saved on change,
 * which fires on blur and Enter, so a half-typed label never hits the network.
 */
function noteField(share: Share, draftId: Uid): HTMLElement {
    return el('input', {
        class: 'share-note',
        type: 'text',
        value: share.note,
        maxlength: 200,
        placeholder: t('library.share.labelPlaceholder'),
        'aria-label': t('library.share.labelAria'),
        onchange: (e: Event) => {
            const note = (e.target as HTMLInputElement).value.trim()
            if (note === share.note) return
            void run(draftId, async () => {
                if (await relabelShare(share.token, note)) {
                    replaceShare({ ...share, note })
                    showNotice(t('library.share.labelSaved'))
                } else failed(t('library.share.labelFailed'))
            })
        }
    })
}

function linkRow(share: Share): HTMLElement {
    const status = el('span', { class: 'backup-ok', role: 'status' })
    const input = el('input', {
        class: 'share-link',
        readonly: 'readonly',
        value: shareUrl(share.token),
        'aria-label': t('library.share.linkAria'),
        onfocus: (e: FocusEvent) => (e.target as HTMLInputElement).select()
    })

    return el('div', { class: 'share-panel' }, [
        input,
        el('div', { class: 'share-row' }, [
            el('button', {
                class: 'btn small',
                text: t('library.share.copyLink'),
                onclick: () => copyLink(input, status)
            }),
            status
        ])
    ])
}

/** The action that starts a share; null once one exists, because then the panel takes over. */
export function shareAction(draftId: Uid): HTMLElement | null {
    if (!isSignedIn() || shareFor(draftId)) return null
    const busy = busyDraftId === draftId

    return iconBtn(
        IC.share,
        busy ? t('library.share.making') : t('library.share.start'),
        () =>
            void run(draftId, async () => {
                const created = await createShare(draftId)
                if (created) {
                    enteringDraftId = draftId
                    replaceShare(created)
                    showNotice(t('library.share.created'))
                    track('share.create')
                } else failed(t('library.share.createFailed'))
            }),
        { disabled: busy, name: 'share' }
    )
}

export function sharePanel(draftId: Uid, draftUpdated: number): HTMLElement | null {
    const share = isSignedIn() ? shareFor(draftId) : undefined
    if (!share) return null
    const busy = busyDraftId === draftId

    const panel = linkRow(share)
    if (enteringDraftId === draftId) {
        enteringDraftId = null
        enterTransient(panel)
    }
    panel.appendChild(noteField(share, draftId))
    const update = el('button', {
        class: 'btn small',
        text: busy ? t('library.share.working') : t('library.share.update'),
        // Only `busy` disables it. Staleness is a hint, not a gate: the drawer can be looking at an
        // `updated` from before the last edit, and re-snapshotting an unchanged draft costs nothing.
        disabled: busy,
        'data-tip': stale(share, draftUpdated)
            ? t('library.share.staleTip')
            : t('library.share.currentTip'),
        onclick: () =>
            void run(draftId, async () => {
                if (await refreshShare(share.token)) {
                    replaceShare({ ...share, updated: Date.now() })
                    showNotice(t('library.share.updated'))
                } else failed(t('library.share.updateFailed'))
            })
    })

    const actions = el('div', { class: 'share-row' }, [
        update,
        iconBtn(
            IC.chart,
            isActivityOpen(share.token)
                ? t('library.share.hideActivity')
                : t('library.share.showActivity'),
            () => {
                toggleActivity(share.token)
                redraw()
            },
            { name: 'chart' }
        ),
        el('button', {
            class: 'btn small ghost danger-text',
            text:
                revokingToken === share.token
                    ? t('library.share.confirmOff')
                    : t('library.share.turnOff'),
            onclick: () => {
                if (revokingToken !== share.token) {
                    revokingToken = share.token
                    redraw()
                    setTimeout(() => {
                        if (revokingToken === share.token) {
                            revokingToken = null
                            redraw()
                        }
                    }, 4000)
                    return
                }
                revokingToken = null
                void run(draftId, async () => {
                    await revokeShare(share.token)
                    forgetActivity(share.token)
                    shares = shares.filter(entry => entry.token !== share.token)
                    showNotice(t('library.share.turnedOff'))
                })
            }
        })
    ])

    panel.appendChild(actions)
    panel.appendChild(
        el('span', {
            class: 'share-meta',
            text: stale(share, draftUpdated)
                ? `${viewsLine(share)} · ${t('library.share.newerEdits')}`
                : viewsLine(share)
        })
    )
    const activity = activityPanel(share.token, redraw)
    if (activity) panel.appendChild(activity)
    return panel
}
