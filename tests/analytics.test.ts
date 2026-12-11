// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

type Sent = {
    name: string
    page: { path: string; title?: string }
    props: Record<string, unknown>
}

type Envelope = { events: Sent[] }

const TOKEN = 'ZmFrZS1zaGFyZS10b2tlbg'

const CONFIG = JSON.stringify({
    project: 'papertrail.cv',
    key: 'pk_test',
    endpoint: 'https://ingest.test/_ra'
})

let sent: Sent[] = []
let urls: string[] = []

async function loadAnalytics() {
    vi.resetModules()
    return import('@/analytics/track')
}

/**
 * The SDK reaches for `sendBeacon` while unloading and `fetch` otherwise. Refusing the beacon
 * keeps everything on the fetch path, whose body is a string this can read without another await.
 */
function captureRequests(): void {
    Object.defineProperty(navigator, 'sendBeacon', {
        configurable: true,
        writable: true,
        value: () => false
    })

    vi.stubGlobal('fetch', (url: string | URL, init?: { body?: string }) => {
        urls.push(String(url))
        if (init?.body) sent.push(...(JSON.parse(init.body) as Envelope).events)
        return Promise.resolve(new Response('{"accepted":1,"rejected":[]}', { status: 202 }))
    })
}

function tick(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
}

/** For the cases that assert silence, where there is no arrival to wait on. */
async function quiet(): Promise<void> {
    await tick(50)
}

function names(): string[] {
    return sent.map(event => event.name)
}

beforeEach(() => {
    sent = []
    urls = []
    localStorage.clear()
    sessionStorage.clear()
    captureRequests()
    vi.stubEnv('VITE_RA_CONFIG', CONFIG)
})

afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

describe('analytics never carries resume content', () => {
    it('reports the share viewer as /s, not the tokenised path', async () => {
        window.history.replaceState({}, '', `/s/${TOKEN}`)
        document.title = 'Jane Doe — Papertrail'
        const analytics = await loadAnalytics()

        analytics.startAnalytics('share')
        analytics.track('share.download')
        await analytics.flushAnalytics()

        expect(names()).toContain('pageview')
        expect(names()).toContain('share.download')
        for (const event of sent) {
            expect(event.page.path).toBe('/s')
            expect(event.page.title).toBeUndefined()
            expect(JSON.stringify(event)).not.toContain(TOKEN)
            expect(JSON.stringify(event)).not.toContain('Jane')
        }
    })

    it('leaves the editor path alone but still drops the title', async () => {
        window.history.replaceState({}, '', '/app')
        document.title = 'Jane Doe — Papertrail'
        const analytics = await loadAnalytics()

        analytics.startAnalytics('editor')
        await analytics.flushAnalytics()

        const pageview = sent.find(event => event.name === 'pageview')
        expect(pageview?.page.path).toBe('/app')
        expect(pageview?.page.title).toBeUndefined()
        expect(urls[0]).toContain('https://ingest.test/_ra')
    })
})

describe('analytics stays quiet until it is started', () => {
    it('drops events raised before startAnalytics', async () => {
        const analytics = await loadAnalytics()

        analytics.track('export.pdf')
        await analytics.flushAnalytics()
        await quiet()

        expect(sent).toHaveLength(0)
    })

    it('flushes events raised while the SDK is still loading', async () => {
        window.history.replaceState({}, '', '/app')
        const analytics = await loadAnalytics()

        analytics.startAnalytics('editor')
        analytics.track('export.pdf', { template: 'classic' })
        await analytics.flushAnalytics()

        const exported = sent.find(event => event.name === 'export.pdf')
        expect(exported?.props.template).toBe('classic')
    })

    it('sends nothing at all when no config is set', async () => {
        vi.stubEnv('VITE_RA_CONFIG', '')
        const analytics = await loadAnalytics()

        analytics.startAnalytics('landing')
        analytics.track('draft.new')
        await analytics.flushAnalytics()
        await quiet()

        expect(sent).toHaveLength(0)
    })
})

describe('the privacy switch', () => {
    it('opts this browser out and back in', async () => {
        window.history.replaceState({}, '', '/privacy')
        const analytics = await loadAnalytics()

        analytics.startAnalytics('legal')
        const privacy = await analytics.privacyControls()
        expect(privacy).not.toBeNull()
        expect(privacy?.isOptedOut()).toBe(false)

        privacy?.optOut()
        analytics.track('draft.new')
        await analytics.flushAnalytics()
        expect(names()).not.toContain('draft.new')
        expect(privacy?.isOptedOut()).toBe(true)

        privacy?.optIn()
        expect(privacy?.isOptedOut()).toBe(false)
    })
})
