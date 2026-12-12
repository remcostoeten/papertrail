import { afterEach, describe, expect, it, vi } from 'vitest'
import { call, origin } from './helpers'

type Forwarded = { url: string; headers: Headers; body: string }

function captureForwarding(): Forwarded[] {
    const sent: Forwarded[] = []
    vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => {
        sent.push({
            url: String(url),
            headers: new Headers(init?.headers),
            body: typeof init?.body === 'string' ? init.body : ''
        })
        return Promise.resolve(
            new Response('{"accepted":1}', {
                status: 202,
                headers: { 'content-type': 'application/json' }
            })
        )
    })
    return sent
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('POST /_ra', () => {
    it('refuses other methods', async () => {
        const response = await call('/_ra')
        expect(response.status).toBe(405)
    })

    it('refuses posts from other sites', async () => {
        const response = await call('/_ra', {
            method: 'POST',
            headers: { origin: 'https://elsewhere.example' },
            body: '{}'
        })
        expect(response.status).toBe(403)
    })

    it('forwards same-site events with the secret and the visitor details', async () => {
        const sent = captureForwarding()
        const body = '{"v":1,"sentAt":"2026-10-15T00:00:00.000Z","events":[]}'
        const response = await call('/_ra', {
            method: 'POST',
            headers: { origin, 'cf-connecting-ip': '203.0.113.9', 'user-agent': 'Test/1.0' },
            body
        })

        expect(response.status).toBe(202)
        expect(sent).toHaveLength(1)
        expect(sent[0]?.url).toBe('https://api.analytics.remcostoeten.nl/v2/events')
        expect(sent[0]?.headers.get('authorization')).toBe('Bearer sk_test')
        expect(sent[0]?.headers.get('x-visitor-ip')).toBe('203.0.113.9')
        expect(sent[0]?.headers.get('x-visitor-ua')).toBe('Test/1.0')
        expect(sent[0]?.body).toBe(body)
    })
})
