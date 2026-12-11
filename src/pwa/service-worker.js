const { version, precache } = self.__PAPERTRAIL_SW__
const CACHE_PREFIX = 'papertrail-'
const CACHE = `${CACHE_PREFIX}${version}`
const SHELL = '/app'
const CACHE_FIRST = new Set(precache.filter(path => path !== SHELL))

function isBypassed(request, url) {
    return (
        request.method !== 'GET' ||
        url.origin !== self.location.origin ||
        url.pathname.startsWith('/api/') ||
        url.pathname === '/s' ||
        url.pathname.startsWith('/s/')
    )
}

function isShellNavigation(request, url) {
    return request.mode === 'navigate' && (url.pathname === SHELL || url.pathname === `${SHELL}/`)
}

function isCacheFirst(url) {
    return url.pathname.startsWith('/assets/') || CACHE_FIRST.has(url.pathname)
}

async function storable(response) {
    if (!response.redirected) return response
    return new Response(await response.blob(), {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
    })
}

async function install() {
    const cache = await caches.open(CACHE)
    await cache.addAll(precache.map(path => new Request(path, { cache: 'reload' })))
}

async function activate() {
    const keys = await caches.keys()
    await Promise.all(
        keys
            .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
            .map(key => caches.delete(key))
    )
    await self.clients.claim()
}

async function networkFirst(event) {
    const cache = await caches.open(CACHE)
    try {
        const response = await fetch(event.request)
        if (response.ok) event.waitUntil(storable(response.clone()).then(r => cache.put(SHELL, r)))
        return response
    } catch (error) {
        const cached = await cache.match(SHELL, { ignoreVary: true })
        if (cached) return cached
        throw error
    }
}

async function cacheFirst(event) {
    const cache = await caches.open(CACHE)
    const cached = await cache.match(event.request, { ignoreVary: true })
    if (cached) return cached
    const response = await fetch(event.request)
    if (response.ok) event.waitUntil(cache.put(event.request, response.clone()))
    return response
}

self.addEventListener('install', event => {
    event.waitUntil(install().then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
    event.waitUntil(activate())
})

self.addEventListener('fetch', event => {
    const { request } = event
    const url = new URL(request.url)
    if (isBypassed(request, url)) return
    if (isShellNavigation(request, url)) event.respondWith(networkFirst(event))
    else if (request.mode !== 'navigate' && isCacheFirst(url)) event.respondWith(cacheFirst(event))
})
