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
    setShareForkable,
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
            status.textContent = 'Copied'
        })
        return
    }
    input.select()
    document.execCommand('copy')
    status.textContent = 'Copied'
}

function viewsLine(share: Share): string {
    const opened = share.views === 1 ? 'Opened once' : `Opened ${share.views} times`
    if (!share.lastViewed) return 'Not opened yet'
    return `${opened}, last on ${new Date(share.lastViewed).toLocaleDateString()}`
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
        placeholder: 'Label, e.g. Bol.com, 3 Sept',
        'aria-label': 'Label for this link',
        onchange: (e: Event) => {
            const note = (e.target as HTMLInputElement).value.trim()
            if (note === share.note) return
            void run(draftId, async () => {
                const saved = await relabelShare(share.token, note)
                if (saved) {
                    replaceShare(saved)
                    showNotice('Share label saved.')
                } else failed('That label could not be saved. Check your connection and try again.')
            })
        }
    })
}

/**
 * Opt-in, and off for every link that already exists: a resume sent to one recruiter should not
 * become a template the whole thread can take without the owner deciding so.
 */
function forkToggle(share: Share, draftId: Uid): HTMLElement {
    const input = el('input', {
        type: 'checkbox',
        checked: share.forkable,
        onchange: (e: Event) => {
            const forkable = (e.target as HTMLInputElement).checked
            void run(draftId, async () => {
                const saved = await setShareForkable(share.token, forkable)
                if (saved) {
                    replaceShare(saved)
                    showNotice(
                        forkable ? 'Readers can now fork this résumé.' : 'Forking turned off.'
                    )
                } else
                    failed('That setting could not be saved. Check your connection and try again.')
            })
        }
    })

    return el('label', { class: 'share-toggle' }, [
        input,
        el('span', { text: 'Let readers fork this into their own Papertrail' })
    ])
}

function forksLine(share: Share): string {
    if (!share.forkable) return 'Forking is off'
    if (share.forks === 0) return 'Forking is on · not forked yet'
    return `Forking is on · forked by ${share.forks === 1 ? '1 person' : `${share.forks} people`}`
}

function linkRow(share: Share): HTMLElement {
    const status = el('span', { class: 'backup-ok', role: 'status' })
    const input = el('input', {
        class: 'share-link',
        readonly: 'readonly',
        value: shareUrl(share.token),
        'aria-label': 'Shareable link',
        onfocus: (e: FocusEvent) => (e.target as HTMLInputElement).select()
    })

    return el('div', { class: 'share-panel' }, [
        input,
        el('div', { class: 'share-row' }, [
            el('button', {
                class: 'btn small',
                text: 'Copy link',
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
        busy ? 'Making a link…' : 'Share a link',
        () =>
            void run(draftId, async () => {
                const created = await createShare(draftId)
                if (created) {
                    enteringDraftId = draftId
                    replaceShare(created)
                    showNotice('Share link created.')
                } else failed('That link could not be made. Check your connection and try again.')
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
        text: busy ? 'Working…' : 'Update to current version',
        // Only `busy` disables it. Staleness is a hint, not a gate: the drawer can be looking at an
        // `updated` from before the last edit, and re-snapshotting an unchanged draft costs nothing.
        disabled: busy,
        'data-tip': stale(share, draftUpdated)
            ? 'The draft changed since this link was made'
            : 'This link already shows the current version',
        onclick: () =>
            void run(draftId, async () => {
                if (await refreshShare(share.token)) {
                    replaceShare({ ...share, updated: Date.now() })
                    showNotice('Shared résumé updated.')
                } else
                    failed('That link could not be updated. Check your connection and try again.')
            })
    })

    const actions = el('div', { class: 'share-row' }, [
        update,
        iconBtn(
            IC.chart,
            isActivityOpen(share.token) ? 'Hide activity' : 'Show activity',
            () => {
                toggleActivity(share.token)
                redraw()
            },
            { name: 'chart' }
        ),
        el('button', {
            class: 'btn small ghost danger-text',
            text: revokingToken === share.token ? 'Really turn off?' : 'Turn off',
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
                    if (!(await revokeShare(share.token))) {
                        failed(
                            'That link could not be turned off. Check your connection and try again.'
                        )
                        return
                    }
                    forgetActivity(share.token)
                    shares = shares.filter(entry => entry.token !== share.token)
                    showNotice('Share link turned off.')
                })
            }
        })
    ])

    panel.appendChild(actions)
    panel.appendChild(forkToggle(share, draftId))
    panel.appendChild(
        el('span', {
            class: 'share-meta',
            text: `${viewsLine(share)}${stale(share, draftUpdated) ? ' · draft has newer edits' : ''}`
        })
    )
    panel.appendChild(el('span', { class: 'share-meta', text: forksLine(share) }))
    const activity = activityPanel(share.token, redraw)
    if (activity) panel.appendChild(activity)
    return panel
}
