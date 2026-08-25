// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Payload = {
    type: string
    projectId: string
    path: string
    meta?: Record<string, unknown>
}

const TOKEN = 'ZmFrZS1zaGFyZS10b2tlbg'

let sent: Payload[] = []

async function loadAnalytics() {
    vi.resetModules()
    return import('@/analytics/track')
}

/**
 * The SDK reaches for `sendBeacon` first and falls back to `fetch`. Refusing the beacon
 * forces the fetch path, whose body is a string this can read without another await.
 */
function captureRequests(): void {
    Object.defineProperty(navigator, 'sendBeacon', {
        configurable: true,
        writable: true,
        value: () => false
    })

    vi.stubGlobal('fetch', (_url: string, init?: { body?: string }) => {
        if (init?.body) sent.push(JSON.parse(init.body) as Payload)
        return Promise.resolve(new Response('{}', { status: 200 }))
    })
}

function tick(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * The SDK arrives on a dynamic import, so a fixed number of ticks is a race: under load the
 * events land in the *next* test's capture. Wait for the events themselves instead.
 */
async function received(count: number): Promise<void> {
    for (let i = 0; i < 400 && sent.length < count; i++) await tick(5)
}

/** For the cases that assert silence, where there is no arrival to wait on. */
async function quiet(): Promise<void> {
    await tick(50)
}

beforeEach(() => {
    sent = []
    localStorage.clear()
    sessionStorage.clear()
    captureRequests()
    vi.stubEnv('VITE_ANALYTICS_DEBUG', '1')
    vi.stubEnv('VITE_ANALYTICS_URL', 'https://ingest.test')
})

afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

describe('analytics never carries a share token', () => {
    it('reports the share viewer as /s, not the tokenised path', async () => {
        window.history.replaceState({}, '', `/s/${TOKEN}`)
        const analytics = await loadAnalytics()

        analytics.startAnalytics('share')
        analytics.track('share.download')
        await received(2)

        expect(sent.length).toBeGreaterThanOrEqual(2)
        for (const event of sent) {
            expect(event.path).toBe('/s')
            expect(JSON.stringify(event)).not.toContain(TOKEN)
        }
    })

    it('leaves the editor path alone', async () => {
        window.history.replaceState({}, '', '/app')
        const analytics = await loadAnalytics()

        analytics.startAnalytics('editor')
        await received(1)

        expect(sent[0]?.path).toBe('/app')
        expect(sent[0]?.projectId).toBe('papertrail')
    })
})

describe('analytics stays quiet until it is started', () => {
    it('drops events raised before startAnalytics', async () => {
        const analytics = await loadAnalytics()

        analytics.track('export.pdf')
        await quiet()

        expect(sent).toHaveLength(0)
    })

    it('flushes events raised while the SDK is still loading', async () => {
        window.history.replaceState({}, '', '/app')
        const analytics = await loadAnalytics()

        analytics.startAnalytics('editor')
        analytics.track('export.pdf', { template: 'classic' })
        await received(2)

        const exported = sent.find(event => event.meta?.eventName === 'export.pdf')
        expect(exported?.meta?.template).toBe('classic')
    })

    it('sends nothing at all when no ingest URL is configured', async () => {
        vi.stubEnv('VITE_ANALYTICS_URL', 'not-a-url')
        const analytics = await loadAnalytics()

        analytics.startAnalytics('landing')
        analytics.track('draft.new')
        await quiet()

        expect(sent).toHaveLength(0)
    })
})
