import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import worker from '../src/index'

type IncomingRequest = Parameters<typeof worker.fetch>[0]

async function get(path: string, headers: Record<string, string> = {}): Promise<Response> {
    const ctx = createExecutionContext()
    const request = new Request(new URL(path, env.APP_ORIGIN), { headers }) as IncomingRequest
    const response = await worker.fetch(request, env, ctx)
    await waitOnExecutionContext(ctx)
    return response
}

describe('/sw.js', () => {
    it('serves the built service worker as uncached JavaScript', async () => {
        const response = await get('/sw.js')
        const script = await response.text()
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
        expect(response.headers.get('cache-control')).toBe('no-cache')
        expect(script).toMatch(
            /^self\.__PAPERTRAIL_SW__ = \{"version":"[0-9a-f]{8}","precache":\["\/app"/
        )
    })

    it('is never localized, even for a Dutch reader', async () => {
        const response = await get('/sw.js', {
            'accept-language': 'nl',
            cookie: 'papertrail_locale=nl'
        })
        expect(response.status).toBe(200)
        expect(response.headers.get('content-language')).toBeNull()
        expect(response.headers.get('location')).toBeNull()
    })
})
