import { COPY_PARAM, PENDING_COPY_KEY } from '@/core/constants'
import { migrate } from '@/core/state'
import { library, persist, switchDraft } from '@/app/store'
import { refreshAll } from '@/app/refresh'
import { apiRequest } from '@/storage/api'
import { isSignedIn } from '@/storage/account-sync'
import { byId } from '@/ui/dom/el'
import { showNotice } from '@/ui/dom/notice'
import { uid } from '@/shared/uid'
import { noop } from '@/shared/noop'
import type { Draft, Resume } from '@/core/types'

type SharedResume = {
    name: string
    updated: number
    data: Resume
}

type PendingCopy = {
    token: string
    at: number
}

/** A request older than this is dropped rather than surprising the user at a much later sign-in. */
const PENDING_TTL = 60 * 60 * 1000

function readPending(): PendingCopy | null {
    try {
        const raw = localStorage.getItem(PENDING_COPY_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as Partial<PendingCopy> | null
        if (!parsed || typeof parsed.token !== 'string' || typeof parsed.at !== 'number')
            return null
        return { token: parsed.token, at: parsed.at }
    } catch {
        noop()
        return null
    }
}

function writePending(pending: PendingCopy | null): void {
    try {
        if (pending) localStorage.setItem(PENDING_COPY_KEY, JSON.stringify(pending))
        else localStorage.removeItem(PENDING_COPY_KEY)
    } catch {
        noop()
    }
}

function status(message: string): void {
    showNotice(message)
}

/**
 * Moves a `?copy=<token>` off the URL and into storage. The sign-in round trip through the
 * provider comes back to a bare `/`, so the request has to live somewhere the redirect can't drop.
 */
export function claimCopyRequest(): void {
    const url = new URL(window.location.href)
    const token = url.searchParams.get(COPY_PARAM)
    if (!token) return
    writePending({ token, at: Date.now() })
    url.searchParams.delete(COPY_PARAM)
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
}

function promptSignIn(): void {
    const signIn = byId<HTMLButtonElement>('signInBtn')
    if (signIn.hidden) {
        status('Sign in is unavailable, so the shared resume could not be forked')
        writePending(null)
        return
    }
    status('Sign in to fork this resume into your library')
    signIn.click()
}

/**
 * Goes through the fork route rather than the public read: that one is authenticated, so the
 * owner's counter can be deduplicated by account, and it is the only route that will hand over
 * a snapshot the owner has not opened to forking.
 */
async function copyShared(token: string): Promise<void> {
    const shared = await apiRequest<SharedResume>(`/api/shared/${encodeURIComponent(token)}/fork`, {
        method: 'POST'
    })
    if (!shared?.data) {
        status('That link is no longer open to forking, so there was nothing to copy')
        return
    }
    const created: Draft = {
        id: uid(),
        name: shared.name || 'Shared resume',
        updated: Date.now(),
        data: migrate(shared.data)
    }
    library.drafts.push(created)
    switchDraft(created.id)
    refreshAll()
    persist()
    status(`Forked "${created.name}" into your library`)
}

/**
 * Runs once the account is known. Signed in: the shared resume becomes a new draft in the
 * library. Signed out: the sign-in menu opens and the request is kept for the return trip.
 */
export async function settleCopyRequest(): Promise<void> {
    const pending = readPending()
    if (!pending) return
    if (Date.now() - pending.at > PENDING_TTL) {
        writePending(null)
        return
    }
    if (!isSignedIn()) {
        promptSignIn()
        return
    }
    writePending(null)
    await copyShared(pending.token)
}
