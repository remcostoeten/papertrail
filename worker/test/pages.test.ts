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

describe('search metadata', () => {
    async function graph(path: string): Promise<Record<string, unknown>[]> {
        const html = await (await get(path)).text()
        const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
        expect(blocks).toHaveLength(1)
        return (JSON.parse(blocks[0]?.[1] ?? '') as { '@graph': Record<string, unknown>[] })[
            '@graph'
        ]
    }

    it('describes a Dutch page in Dutch, at its own URL', async () => {
        const nodes = await graph('/nl/guide')
        const article = nodes.find(node => node['@type'] === 'Article')
        expect(article).toMatchObject({
            inLanguage: 'nl',
            headline: 'Wat recruiters echt lezen in een cv',
            mainEntityOfPage: { '@id': `${env.APP_ORIGIN}/nl/guide#webpage` }
        })
    })

    it.each(['/', '/nl', '/features', '/changelog', '/privacy', '/terms'])(
        'gives %s one valid graph naming its own page',
        async path => {
            const page = (await graph(path)).find(node => node['@type'] === 'WebPage')
            expect(page?.url).toBe(`${env.APP_ORIGIN}${path}`)
        }
    )

    it('previews Dutch pages with the Dutch card', async () => {
        expect(await (await get('/nl')).text()).toContain('https://papertrail.cv/og-nl.png')
        expect(await (await get('/')).text()).not.toContain('og-nl.png')
    })

    it('leaves the other language out of the landing page', async () => {
        const html = await (await get('/nl')).text()
        expect(html).toContain('Veelgestelde vragen')
        expect(html).not.toContain('Common questions')
    })

    it.each([
        ['/nl/', '/nl'],
        ['/nl/guide/?x=1', '/nl/guide?x=1'],
        ['/guide/', '/guide']
    ])('301s %s to %s', async (from, to) => {
        const response = await get(from)
        expect(response.status).toBe(301)
        expect(response.headers.get('location')).toBe(`${env.APP_ORIGIN}${to}`)
    })

    it('answers a missing page with a localized, unindexed 404', async () => {
        const english = await get('/nope')
        expect(english.status).toBe(404)
        expect(await english.text()).toContain('noindex')

        const dutch = await get('/nl/nope')
        expect(dutch.status).toBe(404)
        expect(await dutch.text()).toContain('Deze pagina bestaat niet')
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
