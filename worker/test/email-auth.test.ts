import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { call, origin } from './helpers'

type Sent = { body: { text?: string; to?: string[] }; key: string }

const realFetch = globalThis.fetch
let sent: Sent[] = []
let sendOk = true

/** Nothing here may reach Resend, so the one outbound call the Worker makes is answered locally. */
async function stubFetch(
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1]
): Promise<Response> {
    const outgoing = new Request(input, init)
    if (new URL(outgoing.url).host !== 'api.resend.com') return realFetch(input, init)
    sent.push({
        body: await outgoing.json<Sent['body']>(),
        key: outgoing.headers.get('authorization') ?? ''
    })
    return new Response(sendOk ? '{"id":"stub"}' : '{"error":"nope"}', {
        status: sendOk ? 200 : 422
    })
}

function linkFrom(index = 0): string {
    return /https?:\/\/\S+/.exec(sent[index]?.body.text ?? '')?.[0] ?? ''
}

async function requestLink(email: unknown): Promise<Response> {
    return call('/api/auth/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ email })
    })
}

function sessionCookie(response: Response): string {
    return /papertrail_session=([^;]*)/.exec(response.headers.get('set-cookie') ?? '')?.[1] ?? ''
}

beforeEach(() => {
    sent = []
    sendOk = true
    globalThis.fetch = stubFetch
})

afterEach(async () => {
    globalThis.fetch = realFetch
    await env.DB.prepare('DELETE FROM login_tokens').run()
})

describe('POST /api/auth/email', () => {
    it('mails a link and keeps only its hash', async () => {
        const response = await requestLink('Someone@Example.com')
        expect(response.status).toBe(204)
        expect(sent).toHaveLength(1)
        expect(sent[0]?.key).toBe('Bearer resend-test-key')
        expect(sent[0]?.body.to).toEqual(['someone@example.com'])

        const token = new URL(linkFrom()).searchParams.get('token') ?? ''
        expect(token).toHaveLength(32)

        const rows = await env.DB.prepare('SELECT hash, email FROM login_tokens').all<{
            hash: string
            email: string
        }>()
        expect(rows.results).toHaveLength(1)
        expect(rows.results[0]?.email).toBe('someone@example.com')
        expect(rows.results[0]?.hash).not.toContain(token)
    })

    it('answers the same 204 for an address it will not mail, so it is no account oracle', async () => {
        expect((await requestLink('not-an-email')).status).toBe(204)
        expect((await requestLink(42)).status).toBe(204)
        expect(sent).toHaveLength(0)
    })

    it('rejects a cross-origin caller outright', async () => {
        const response = await call('/api/auth/email', {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: 'https://elsewhere.example' },
            body: JSON.stringify({ email: 'someone@example.com' })
        })
        expect(response.status).toBe(403)
        expect(sent).toHaveLength(0)
    })

    it('will not send a second link to the same address inside the cooldown', async () => {
        await requestLink('cooldown@example.com')
        await requestLink('cooldown@example.com')
        expect(sent).toHaveLength(1)
    })

    it('records nothing when the send itself fails', async () => {
        sendOk = false
        expect((await requestLink('down@example.com')).status).toBe(204)
        const rows = await env.DB.prepare('SELECT hash FROM login_tokens').all()
        expect(rows.results).toHaveLength(0)
    })
})

describe('GET /api/auth/email/callback', () => {
    it('signs the reader in and lands them in the editor', async () => {
        await requestLink('new@example.com')
        const response = await call(new URL(linkFrom()).pathname + new URL(linkFrom()).search, {
            redirect: 'manual'
        })

        expect(response.status).toBe(302)
        expect(response.headers.get('location')).toBe(`${origin}/app`)
        expect(sessionCookie(response)).toBeTruthy()

        const me = await call('/api/auth/me', {
            headers: { cookie: `papertrail_session=${sessionCookie(response)}` }
        })
        expect(await me.json()).toMatchObject({ account: { email: 'new@example.com' } })
    })

    it('spends the link once', async () => {
        await requestLink('once@example.com')
        const link = new URL(linkFrom())
        const path = link.pathname + link.search

        expect(sessionCookie(await call(path, { redirect: 'manual' }))).toBeTruthy()
        const replay = await call(path, { redirect: 'manual' })
        expect(replay.status).toBe(302)
        expect(replay.headers.get('set-cookie')).toBeNull()
    })

    it('refuses a token that is merely well shaped', async () => {
        const response = await call(
            '/api/auth/email/callback?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            {
                redirect: 'manual'
            }
        )
        expect(response.headers.get('set-cookie')).toBeNull()
    })

    it('refuses a link past its expiry', async () => {
        await requestLink('stale@example.com')
        const link = new URL(linkFrom())
        await env.DB.prepare('UPDATE login_tokens SET expires_at = ?')
            .bind(Date.now() - 1)
            .run()

        const response = await call(link.pathname + link.search, { redirect: 'manual' })
        expect(response.headers.get('set-cookie')).toBeNull()
    })
})

/** A magic link proves an address and nothing else — it must not flatten a name Google supplied. */
describe('linking a magic link onto an existing account', () => {
    it('lands on the account that already owns the address and keeps its name', async () => {
        const { linkIdentity } = await import('../src/index')
        const existing = await linkIdentity(
            'google',
            { subject: 'g-mail-1', email: 'both@example.com', name: 'Real Name' },
            env
        )

        await requestLink('both@example.com')
        const link = new URL(linkFrom())
        const response = await call(link.pathname + link.search, { redirect: 'manual' })

        const me = await call('/api/auth/me', {
            headers: { cookie: `papertrail_session=${sessionCookie(response)}` }
        })
        expect(await me.json()).toMatchObject({
            account: { email: 'both@example.com', name: 'Real Name' }
        })

        const rows = await env.DB.prepare('SELECT provider FROM identities WHERE user_id = ?')
            .bind(existing)
            .all<{ provider: string }>()
        expect(rows.results.map(row => row.provider).sort()).toEqual(['email', 'google'])
    })
})
