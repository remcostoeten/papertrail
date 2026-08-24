// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COPY_PARAM, PENDING_COPY_KEY } from '@/core/constants'
import { blankResume } from '@/core/state'
import { bootApp } from './helpers/app'

let signedIn = false

vi.mock('@/storage/account-sync', () => ({
    isSignedIn: () => signedIn,
    scheduleLibrarySync: () => undefined
}))

async function boot() {
    return bootApp(async () => {
        const copy = await import('@/app/copy-shared')
        return { copy }
    })
}

/** Only the fork route answers: the public read is not what a completed fork goes through. */
function stubSharedFetch(name: string, status = 200): void {
    vi.stubGlobal(
        'fetch',
        vi.fn((input: string | URL | Request) => {
            const url = input instanceof Request ? input.url : input.toString()
            if (!url.includes('/api/shared/tok123/fork'))
                return Promise.resolve(new Response(null, { status: 404 }))
            if (status !== 200) return Promise.resolve(new Response(null, { status }))
            const data = blankResume()
            data.personal.name = 'Shared Person'
            return Promise.resolve(Response.json({ name, updated: 1, data }))
        })
    )
}

beforeEach(() => {
    localStorage.clear()
    signedIn = false
    window.history.replaceState(null, '', '/')
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('copying a shared resume', () => {
    it('moves the ?copy token off the URL and into storage', async () => {
        window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123&other=1`)
        const { copy } = await boot()
        copy.claimCopyRequest()
        expect(window.location.search).toBe('?other=1')
        const pending = JSON.parse(localStorage.getItem(PENDING_COPY_KEY) ?? '{}') as {
            token?: string
        }
        expect(pending.token).toBe('tok123')
    })

    it('adds the shared resume to a signed-in library and switches to it', async () => {
        signedIn = true
        stubSharedFetch('Jane — Acme')
        window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123`)
        const { app, copy } = await boot()
        const before = app.library.drafts.length
        copy.claimCopyRequest()
        await copy.settleCopyRequest()

        expect(app.library.drafts.length).toBe(before + 1)
        expect(app.draft().name).toBe('Jane — Acme')
        expect(app.getState().personal.name).toBe('Shared Person')
        expect(localStorage.getItem(PENDING_COPY_KEY)).toBeNull()
        expect(document.getElementById('saveState')?.textContent).toContain('Forked')
    })

    it('adds nothing when the owner has turned forking off since the click', async () => {
        signedIn = true
        stubSharedFetch('Jane — Acme', 403)
        window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123`)
        const { app, copy } = await boot()
        const before = app.library.drafts.length
        copy.claimCopyRequest()
        await copy.settleCopyRequest()

        expect(app.library.drafts.length).toBe(before)
        expect(document.getElementById('saveState')?.textContent).toContain(
            'no longer open to forking'
        )
    })

    it('keeps the request and asks for a sign-in when signed out', async () => {
        stubSharedFetch('Jane — Acme')
        window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123`)
        const { app, copy } = await boot()
        const signIn = document.getElementById('signInBtn') as HTMLButtonElement
        signIn.hidden = false
        const before = app.library.drafts.length
        copy.claimCopyRequest()
        await copy.settleCopyRequest()

        expect(app.library.drafts.length).toBe(before)
        expect(localStorage.getItem(PENDING_COPY_KEY)).not.toBeNull()
        expect(document.getElementById('saveState')?.textContent).toContain('Sign in')
    })

    it('drops a request that sat around for over an hour', async () => {
        signedIn = true
        stubSharedFetch('Jane — Acme')
        localStorage.setItem(
            PENDING_COPY_KEY,
            JSON.stringify({ token: 'tok123', at: Date.now() - 2 * 60 * 60 * 1000 })
        )
        const { app, copy } = await boot()
        const before = app.library.drafts.length
        await copy.settleCopyRequest()
        expect(app.library.drafts.length).toBe(before)
        expect(localStorage.getItem(PENDING_COPY_KEY)).toBeNull()
    })
})
