import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const ORIGIN = 'https://papertrail.test'
const PRECACHE = ['/app', '/site.webmanifest', '/assets/app-1.js', '/assets/serif-2.woff']

const TEMPLATE = readFileSync(
    fileURLToPath(new URL('../src/pwa/service-worker.js', import.meta.url)),
    'utf8'
)

type Handler = (event: FakeEvent) => void

type FakeRequest = { url: string; method: string; mode: string }

type FakeEvent = {
    request: FakeRequest
    responded: Promise<Response> | null
    waits: Promise<unknown>[]
    respondWith: (response: Promise<Response>) => void
    waitUntil: (promise: Promise<unknown>) => void
}

function keyOf(request: string | { url: string }): string {
    return new URL(typeof request === 'string' ? request : request.url, ORIGIN).href
}

class FakeCache {
    entries = new Map<string, Response>()

    async addAll(requests: { url: string }[]): Promise<void> {
        for (const request of requests) {
            this.entries.set(keyOf(request), await network(request.url))
        }
    }

    async put(request: string | { url: string }, response: Response): Promise<void> {
        this.entries.set(keyOf(request), response)
    }

    async match(request: string | { url: string }): Promise<Response | undefined> {
        return this.entries.get(keyOf(request))?.clone()
    }
}

class ShimRequest {
    url: string
    cache: string | undefined
    constructor(url: string, init?: { cache?: string }) {
        this.url = new URL(url, ORIGIN).href
        this.cache = init?.cache
    }
}

let stores: Map<string, FakeCache>
let handlers: Map<string, Handler>
let online: boolean
let skipWaiting: ReturnType<typeof vi.fn>
let claim: ReturnType<typeof vi.fn>
let network: (url: string) => Promise<Response>

const caches = {
    async open(name: string) {
        const found = stores.get(name) ?? new FakeCache()
        stores.set(name, found)
        return found
    },
    async keys() {
        return [...stores.keys()]
    },
    async delete(name: string) {
        return stores.delete(name)
    }
}

function event(request: Partial<FakeRequest> & { url: string }): FakeEvent {
    const fake: FakeEvent = {
        request: { method: 'GET', mode: 'cors', ...request, url: keyOf(request.url) },
        responded: null,
        waits: [],
        respondWith: response => {
            fake.responded = response
        },
        waitUntil: promise => {
            fake.waits.push(promise)
        }
    }
    return fake
}

async function dispatch(type: string, fake: FakeEvent): Promise<void> {
    handlers.get(type)?.(fake)
    await Promise.all(fake.waits)
}

async function respond(request: Partial<FakeRequest> & { url: string }): Promise<Response | null> {
    const fake = event(request)
    handlers.get('fetch')?.(fake)
    const response = fake.responded ? await fake.responded : null
    await Promise.all(fake.waits)
    return response
}

function boot(version = 'v1'): void {
    const self = {
        __PAPERTRAIL_SW__: { version, precache: PRECACHE },
        location: new URL(ORIGIN),
        clients: { claim },
        skipWaiting,
        addEventListener: (type: string, handler: Handler) => handlers.set(type, handler)
    }
    // oxlint-disable-next-line no-implied-eval -- the worker ships as a template string, not a module
    const run = new Function('self', 'caches', 'fetch', 'Request', TEMPLATE)
    run(self, caches, (request: { url: string }) => network(request.url), ShimRequest)
}

beforeEach(() => {
    stores = new Map()
    handlers = new Map()
    online = true
    skipWaiting = vi.fn(async () => undefined)
    claim = vi.fn(async () => undefined)
    network = vi.fn(async (url: string) => {
        if (!online) throw new TypeError('Failed to fetch')
        return new Response(`fresh ${new URL(url).pathname}`, { status: 200 })
    })
    boot()
})

describe('install and activate', () => {
    it('precaches the shell and takes over without waiting', async () => {
        await dispatch('install', event({ url: '/' }))
        expect([...(stores.get('papertrail-v1')?.entries.keys() ?? [])]).toEqual(
            PRECACHE.map(path => `${ORIGIN}${path}`)
        )
        expect(skipWaiting).toHaveBeenCalled()
    })

    it('drops the caches of earlier deploys and claims open pages', async () => {
        stores.set('papertrail-v0', new FakeCache())
        stores.set('papertrail-v1', new FakeCache())
        stores.set('unrelated', new FakeCache())
        await dispatch('activate', event({ url: '/' }))
        expect([...stores.keys()]).toEqual(['papertrail-v1', 'unrelated'])
        expect(claim).toHaveBeenCalled()
    })
})

describe('fetch', () => {
    it.each([
        ['an API call', { url: '/api/library' }],
        ['a share page', { url: '/s/abc123', mode: 'navigate' }],
        ['a cross-origin request', { url: 'https://cdn.example.com/assets/app-1.js' }],
        ['a write', { url: '/assets/app-1.js', method: 'POST' }],
        ['a write to the shell', { url: '/app', method: 'POST', mode: 'navigate' }],
        ['another page', { url: '/', mode: 'navigate' }],
        ['an unlisted file', { url: '/robots.txt' }]
    ])('leaves %s to the network', async (_label, request) => {
        expect(await respond(request)).toBeNull()
    })

    it('serves the shell fresh from the network and keeps a copy', async () => {
        const response = await respond({ url: '/app?example=1', mode: 'navigate' })
        expect(await response?.text()).toBe('fresh /app')
        const kept = await stores.get('papertrail-v1')?.match('/app')
        expect(await kept?.text()).toBe('fresh /app')
    })

    it('falls back to the cached shell offline', async () => {
        await dispatch('install', event({ url: '/' }))
        online = false
        const response = await respond({ url: '/app/', mode: 'navigate' })
        expect(await response?.text()).toBe('fresh /app')
    })

    it('fails like the network does offline with nothing cached', async () => {
        online = false
        await expect(respond({ url: '/app', mode: 'navigate' })).rejects.toThrow('Failed to fetch')
    })

    it('answers hashed assets from the cache first', async () => {
        const cache = await caches.open('papertrail-v1')
        await cache.put('/assets/app-1.js', new Response('cached', { status: 200 }))
        const response = await respond({ url: '/assets/app-1.js' })
        expect(await response?.text()).toBe('cached')
        expect(network).not.toHaveBeenCalled()
    })

    it('caches an asset it had not precached on first use', async () => {
        const response = await respond({ url: '/assets/late-3.js' })
        expect(await response?.text()).toBe('fresh /assets/late-3.js')
        online = false
        const again = await respond({ url: '/assets/late-3.js' })
        expect(await again?.text()).toBe('fresh /assets/late-3.js')
    })
})
