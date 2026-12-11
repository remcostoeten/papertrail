// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { LIB_KEY } from '@/core/constants'
import type { Library } from '@/core/types'
import { bootApp } from './helpers/app'

type Listener = { target: EventTarget; type: string; listener: EventListenerOrEventListenerObject }

const wired: Listener[] = []

function captureListeners(): void {
    for (const target of [window, document] as EventTarget[]) {
        const original = target.addEventListener.bind(target)
        vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
            if (listener) wired.push({ target, type, listener })
            original(type, listener, options)
        })
    }
}

async function boot() {
    return bootApp(async () => {
        const liveSync = await import('@/app/live-sync')
        const account = await import('@/storage/account-sync')
        const history = await import('@/core/history')
        captureListeners()
        liveSync.wireLiveSync()
        return { account, history }
    })
}

function json(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' }
    })
}

function withName(library: Library, name: string, updated: number): Library {
    const copy = structuredClone(library)
    const current = copy.drafts.find(entry => entry.id === copy.currentId)
    if (!current) throw new Error('no current draft')
    current.data.personal.name = name
    current.updated = updated
    return copy
}

function sendStorage(library: Library): void {
    window.dispatchEvent(
        new StorageEvent('storage', {
            key: LIB_KEY,
            newValue: JSON.stringify(library),
            storageArea: localStorage
        })
    )
}

function setVisibility(state: DocumentVisibilityState): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
})

afterEach(() => {
    wired
        .splice(0)
        .forEach(({ target, type, listener }) => target.removeEventListener(type, listener))
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
})

describe('another tab saving the library', () => {
    it('merges a newer copy of the current draft and redraws', async () => {
        const { app } = await boot()
        sendStorage(withName(app.library, 'Other Tab', Date.now() + 1000))

        expect(app.getState().personal.name).toBe('Other Tab')
        expect(document.querySelector('#sheet .r-name')?.textContent).toBe('Other Tab')
    })

    it('ignores an older copy and keeps the live resume and its undo history', async () => {
        const { app, history } = await boot()
        history.primeHistory(app.getState())
        app.getState().personal.name = 'Mine'
        app.persist()
        const live = app.getState()
        const stale = withName(app.library, 'Stale', 1)
        localStorage.setItem(LIB_KEY, JSON.stringify(stale))

        sendStorage(stale)

        expect(app.getState()).toBe(live)
        expect(app.getState().personal.name).toBe('Mine')
        expect(history.canUndo()).toBe(true)
        const saved = JSON.parse(localStorage.getItem(LIB_KEY) ?? '{}') as Library
        expect(saved.drafts.find(entry => entry.id === saved.currentId)?.data.personal.name).toBe(
            'Mine'
        )
    })

    it('takes a draft added in the other tab without writing back', async () => {
        const { app } = await boot()
        app.persist()
        const incoming = structuredClone(app.library)
        const added = structuredClone(incoming.drafts[0]!)
        added.id = 'other-tab-draft'
        added.name = 'From the other tab'
        incoming.drafts.push(added)
        const serialized = JSON.stringify(incoming)
        localStorage.setItem(LIB_KEY, serialized)
        const live = app.getState()

        sendStorage(incoming)

        expect(app.library.drafts.map(entry => entry.id)).toContain('other-tab-draft')
        expect(app.getState()).toBe(live)
        expect(localStorage.getItem(LIB_KEY)).toBe(serialized)
    })
})

describe('signed in', () => {
    let remote: Library | null = null
    let fetchMock: ReturnType<typeof vi.fn>

    async function signIn() {
        const harness = await boot()
        remote = structuredClone(harness.app.library)
        fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = input instanceof Request ? input.url : input.toString()
            if (url.endsWith('/api/auth/providers')) return json({ providers: ['google'] })
            if (url.endsWith('/api/auth/me'))
                return json({ account: { email: 'a@b.c', name: 'A' } })
            if (url.endsWith('/api/library') && init?.method === 'PUT') return json({})
            if (url.endsWith('/api/library')) return json({ library: remote })
            return new Response(null, { status: 404 })
        })
        vi.stubGlobal('fetch', fetchMock)
        await harness.account.initializeAccount(harness.app.library)
        return harness
    }

    function libraryCalls(method: 'GET' | 'PUT') {
        return fetchMock.mock.calls.filter(([input, init]) => {
            const options = init as RequestInit | undefined
            return String(input).endsWith('/api/library') && (options?.method ?? 'GET') === method
        })
    }

    it('flushes a pending sync with keepalive when the page is hidden away', async () => {
        const { app } = await signIn()
        app.getState().personal.name = 'Last Edit'
        app.persist()
        expect(libraryCalls('PUT')).toHaveLength(0)

        window.dispatchEvent(new Event('pagehide'))

        const puts = libraryCalls('PUT')
        expect(puts).toHaveLength(1)
        const init = puts[0]?.[1] as RequestInit
        expect(init.keepalive).toBe(true)
        expect(init.credentials).toBe('include')
        const body = JSON.parse(init.body as string) as { library: Library }
        expect(body.library.drafts.some(entry => entry.data.personal.name === 'Last Edit')).toBe(
            true
        )

        vi.advanceTimersByTime(1000)
        expect(libraryCalls('PUT')).toHaveLength(1)
    })

    it('refetches the library when the tab is shown again and merges it in', async () => {
        const { app } = await signIn()
        vi.advanceTimersByTime(1000)
        expect(libraryCalls('GET')).toHaveLength(1)

        vi.setSystemTime(Date.now() + 31_000)
        remote = withName(app.library, 'Other Device', Date.now())
        setVisibility('visible')

        await vi.waitFor(() => expect(app.getState().personal.name).toBe('Other Device'))
        expect(libraryCalls('GET')).toHaveLength(2)
        expect(document.querySelector('#sheet .r-name')?.textContent).toBe('Other Device')

        window.dispatchEvent(new Event('focus'))
        await Promise.resolve()
        expect(libraryCalls('GET')).toHaveLength(2)
    })
})
