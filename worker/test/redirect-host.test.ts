import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import worker from '../src/index'

type IncomingRequest = Parameters<typeof worker.fetch>[0]

const REDIRECT_HOST = 'alias.example'
const WWW_HOST = 'www.alias.example'

async function get(url: string, redirecting: boolean): Promise<Response> {
    const ctx = createExecutionContext()
    const bindings = redirecting ? { ...env, REDIRECT_HOST: `${REDIRECT_HOST}, ${WWW_HOST}` } : env
    const response = await worker.fetch(new Request(url) as IncomingRequest, bindings, ctx)
    await waitOnExecutionContext(ctx)
    return response
}

describe('redirect host', () => {
    it('301s the redirected host to APP_ORIGIN, preserving path and query', async () => {
        const response = await get(`https://${REDIRECT_HOST}/s/abc?utm=x`, true)
        expect(response.status).toBe(301)
        expect(response.headers.get('location')).toBe(new URL('/s/abc?utm=x', env.APP_ORIGIN).href)
    })

    it('redirects api paths too, before any handler reads them', async () => {
        const response = await get(`https://${REDIRECT_HOST}/api/auth/me`, true)
        expect(response.status).toBe(301)
        expect(response.headers.get('location')).toBe(new URL('/api/auth/me', env.APP_ORIGIN).href)
    })

    it('redirects every listed host', async () => {
        const response = await get(`https://${WWW_HOST}/features`, true)
        expect(response.status).toBe(301)
        expect(response.headers.get('location')).toBe(new URL('/features', env.APP_ORIGIN).href)
    })

    it('leaves the canonical origin alone', async () => {
        const response = await get(new URL('/api/auth/providers', env.APP_ORIGIN).href, true)
        expect(response.status).toBe(200)
    })

    it('is inert when REDIRECT_HOST is unset', async () => {
        const response = await get(`https://${REDIRECT_HOST}/api/auth/providers`, false)
        expect(response.status).toBe(200)
    })
})
