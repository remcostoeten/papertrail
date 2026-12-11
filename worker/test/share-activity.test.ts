import { describe, expect, it } from 'vitest'
import { authed, call, draft, origin, putLibrary, signIn } from './helpers'

type Event = { at: number; kind: string; country: string; referrer: string }

async function seeded(): Promise<{ cookie: string; token: string }> {
    const { cookie } = await signIn()
    await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', 1000)] })
    const created = await call(
        '/api/shares',
        authed(cookie, { method: 'POST', json: { draftId: 'a' } })
    )
    const { share } = await created.json<{ share: { token: string } }>()
    return { cookie, token: share.token }
}

async function activity(cookie: string, token: string): Promise<Event[]> {
    const response = await call(`/api/shares/${token}/activity`, authed(cookie))
    expect(response.status).toBe(200)
    return (await response.json<{ events: Event[] }>()).events
}

async function report(
    token: string,
    kind: string,
    headers?: Record<string, string>
): Promise<Response> {
    return call(`/api/shared/${token}/event`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ kind })
    })
}

describe('share activity', () => {
    it('logs an open for every public read, alongside the counter', async () => {
        const { cookie, token } = await seeded()
        await call(`/api/shared/${token}`)
        await call(`/api/shared/${token}`)

        const events = await activity(cookie, token)
        expect(events.map(event => event.kind)).toEqual(['open', 'open'])
    })

    it('records what the reader did with the page', async () => {
        const { cookie, token } = await seeded()
        expect((await report(token, 'download')).status).toBe(204)
        expect((await report(token, 'copy')).status).toBe(204)

        const events = await activity(cookie, token)
        expect(events.map(event => event.kind)).toEqual(['copy', 'download'])
    })

    it('keeps the referring host and drops the rest of the URL', async () => {
        const { cookie, token } = await seeded()
        await call(`/api/shared/${token}`, {
            headers: { referer: 'https://jobs.example/a/secret?q=1' }
        })

        const [event] = await activity(cookie, token)
        expect(event?.referrer).toBe('jobs.example')
    })

    it('refuses unknown events, unknown tokens and other origins', async () => {
        const { token } = await seeded()
        expect((await report(token, 'hack')).status).toBe(400)
        expect((await report('nonexistenttoken0000', 'download')).status).toBe(404)
        expect((await report(token, 'download', { origin: 'https://evil.example' })).status).toBe(
            403
        )
    })

    it('keeps another user from reading my log', async () => {
        const { token } = await seeded()
        const other = await signIn()
        const response = await call(`/api/shares/${token}/activity`, authed(other.cookie))
        expect(response.status).toBe(404)
    })

    it('needs a session', async () => {
        const { token } = await seeded()
        expect((await call(`/api/shares/${token}/activity`)).status).toBe(401)
    })

    it('hides the log once the link is revoked', async () => {
        const { cookie, token } = await seeded()
        await call(`/api/shared/${token}`)
        await call(`/api/shares/${token}`, authed(cookie, { method: 'DELETE' }))
        expect((await call(`/api/shares/${token}/activity`, authed(cookie))).status).toBe(404)
    })
})
