import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import worker from '../src/index'

type IncomingRequest = Parameters<typeof worker.fetch>[0]

const SECURE = { ...env, APP_ORIGIN: 'https://papertrail.test' }

function canonical(path: string): RegExp {
    return new RegExp(`<link rel="canonical" href="${env.APP_ORIGIN}${path}" ?/?>`)
}

async function get(
    path: string,
    headers: Record<string, string> = {},
    bindings: typeof env = env
): Promise<Response> {
    const ctx = createExecutionContext()
    const request = new Request(new URL(path, bindings.APP_ORIGIN), {
        headers: { accept: 'text/html', ...headers }
    }) as IncomingRequest
    const response = await worker.fetch(request, bindings, ctx)
    await waitOnExecutionContext(ctx)
    return response
}

describe('localized pages', () => {
    it('serves the Dutch page under /nl with its own canonical', async () => {
        const response = await get('/nl/features')
        const html = await response.text()
        expect(response.status).toBe(200)
        expect(response.headers.get('content-language')).toBe('nl')
        expect(response.headers.get('vary')).toBeNull()
        expect(html).toContain('<html lang="nl" data-server-locale="nl">')
        expect(html).toMatch(canonical('/nl/features'))
        expect(html).toContain('href="/nl/guide" data-i18n="common.guide"')
        expect(html).toContain('href="/app" data-i18n="common.openApp"')
        expect(html).toContain('hreflang="en" href="https://papertrail.cv/features"')
        expect(html).toContain('hreflang="nl" href="https://papertrail.cv/nl/features"')
    })

    it('serves the Dutch landing at /nl', async () => {
        const html = await (await get('/nl')).text()
        expect(html).toContain('<html lang="nl" data-server-locale="nl">')
        expect(html).toMatch(canonical('/nl'))
        expect(html).toMatch(
            new RegExp(`<meta property="og:url" content="${env.APP_ORIGIN}/nl" ?/?>`)
        )
    })

    it('keeps English at the root for a reader with no preference', async () => {
        const response = await get('/features')
        const html = await response.text()
        expect(response.status).toBe(200)
        expect(response.headers.get('vary')).toContain('Accept-Language')
        expect(html).toContain('<html lang="en" data-server-locale="en">')
        expect(html).toContain('<link rel="canonical" href="https://papertrail.cv/features" />')
    })

    it('sends a Dutch reader from an English URL to the Dutch one', async () => {
        const byHeader = await get('/features?ref=x', { 'accept-language': 'nl-NL,nl;q=0.9' })
        expect(byHeader.status).toBe(302)
        expect(byHeader.headers.get('location')).toBe(`${env.APP_ORIGIN}/nl/features?ref=x`)
        expect(byHeader.headers.get('vary')).toContain('Accept-Language')

        const byCookie = await get('/', { cookie: 'papertrail_locale=nl' })
        expect(byCookie.status).toBe(302)
        expect(byCookie.headers.get('location')).toBe(`${env.APP_ORIGIN}/nl`)
    })

    it('never redirects away from a Dutch URL', async () => {
        const response = await get('/nl/guide', { cookie: 'papertrail_locale=en' })
        expect(response.status).toBe(200)
        expect(await response.text()).toContain('data-server-locale="nl"')
    })

    it('leaves the editor on one URL, negotiated as before', async () => {
        const response = await get('/app', { 'accept-language': 'nl' })
        expect(response.status).toBe(200)
        expect(response.headers.get('content-language')).toBe('nl')
    })
})

describe('transport', () => {
    it('301s plain http to https on a secure origin', async () => {
        const response = await get(
            '/guide?x=1',
            {},
            { ...SECURE, APP_ORIGIN: 'http://papertrail.test' }
        )
        expect(response.status).toBe(200)

        const ctx = createExecutionContext()
        const request = new Request('http://papertrail.test/guide?x=1') as IncomingRequest
        const insecure = await worker.fetch(request, SECURE, ctx)
        expect(insecure.status).toBe(301)
        expect(insecure.headers.get('location')).toBe('https://papertrail.test/guide?x=1')
    })

    it('sets HSTS only on a secure origin', async () => {
        expect((await get('/')).headers.get('strict-transport-security')).toBeNull()
        const secure = await get('/', {}, SECURE)
        expect(secure.headers.get('strict-transport-security')).toContain('max-age=31536000')
    })
})
