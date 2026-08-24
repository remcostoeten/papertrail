import { describe, expect, it } from 'vitest'
import { authed, call, draft, putLibrary, signIn } from './helpers'

type Share = {
    token: string
    draftId: string
    name: string
    note: string
    created: number
    updated: number
    views: number
    lastViewed: number | null
}

async function share(cookie: string, draftId: string): Promise<Share> {
    const response = await call(
        '/api/shares',
        authed(cookie, { method: 'POST', json: { draftId } })
    )
    expect(response.status).toBe(200)
    return (await response.json<{ share: Share }>()).share
}

async function listShares(cookie: string): Promise<Share[]> {
    const response = await call('/api/shares', authed(cookie))
    return (await response.json<{ shares: Share[] }>()).shares
}

async function seeded(): Promise<string> {
    const { cookie } = await signIn()
    await putLibrary(cookie, {
        currentId: 'a',
        drafts: [draft('a', 1000, { v: 1 }), draft('b', 1000)]
    })
    return cookie
}

describe('share links', () => {
    it('mints an unguessable token and serves the snapshot publicly', async () => {
        const cookie = await seeded()
        const created = await share(cookie, 'a')
        expect(created.token).toMatch(/^[0-9A-Za-z]{22}$/)
        expect(created.name).toBe('Draft a')
        expect(created.views).toBe(0)

        const response = await call(`/api/shared/${created.token}`)
        expect(response.status).toBe(200)
        expect(response.headers.get('cache-control')).toBe('private, no-store')
        expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
        expect(await response.json()).toEqual({
            name: 'Draft a',
            updated: created.updated,
            data: { title: 'a', v: 1 }
        })
    })

    it('counts views', async () => {
        const cookie = await seeded()
        const { token } = await share(cookie, 'a')
        await call(`/api/shared/${token}`)
        await call(`/api/shared/${token}`)

        const [listed] = await listShares(cookie)
        expect(listed?.views).toBe(2)
        expect(listed?.lastViewed).not.toBeNull()
    })

    it('hands back the same link when a draft is shared twice', async () => {
        const cookie = await seeded()
        const first = await share(cookie, 'a')
        const second = await share(cookie, 'a')
        expect(second.token).toBe(first.token)
        expect(await listShares(cookie)).toHaveLength(1)
    })

    it('refuses to share a draft that does not exist or was deleted', async () => {
        const cookie = await seeded()
        const missing = await call(
            '/api/shares',
            authed(cookie, { method: 'POST', json: { draftId: 'nope' } })
        )
        expect(missing.status).toBe(404)

        await putLibrary(cookie, {
            currentId: 'b',
            drafts: [],
            deleted: [{ id: 'a', at: Date.now() }]
        })
        const buried = await call(
            '/api/shares',
            authed(cookie, { method: 'POST', json: { draftId: 'a' } })
        )
        expect(buried.status).toBe(404)
    })

    it('is a snapshot until refreshed', async () => {
        const cookie = await seeded()
        const { token } = await share(cookie, 'a')
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', 2000, { v: 2 })] })

        const stale = await (await call(`/api/shared/${token}`)).json<{ data: unknown }>()
        expect(stale.data).toEqual({ title: 'a', v: 1 })

        const refreshed = await call(
            `/api/shares/${token}/refresh`,
            authed(cookie, { method: 'POST' })
        )
        expect(refreshed.status).toBe(200)
        const fresh = await (await call(`/api/shared/${token}`)).json<{ data: unknown }>()
        expect(fresh.data).toEqual({ title: 'a', v: 2 })
    })

    it('stores a private label for the owner', async () => {
        const cookie = await seeded()
        const { token } = await share(cookie, 'a')
        const response = await call(
            `/api/shares/${token}`,
            authed(cookie, { method: 'PATCH', json: { note: '  Bol.com, 3 Sept  ' } })
        )
        expect(response.status).toBe(200)
        expect((await listShares(cookie))[0]?.note).toBe('Bol.com, 3 Sept')

        const shared = await (await call(`/api/shared/${token}`)).json<Record<string, unknown>>()
        expect(shared).not.toHaveProperty('note')

        const bad = await call(
            `/api/shares/${token}`,
            authed(cookie, { method: 'PATCH', json: {} })
        )
        expect(bad.status).toBe(400)
    })

    it('revokes: the public route answers 404 and the link leaves the list', async () => {
        const cookie = await seeded()
        const { token } = await share(cookie, 'a')
        const revoked = await call(`/api/shares/${token}`, authed(cookie, { method: 'DELETE' }))
        expect(revoked.status).toBe(204)

        expect((await call(`/api/shared/${token}`)).status).toBe(404)
        expect(await listShares(cookie)).toEqual([])
        expect((await share(cookie, 'a')).token).not.toBe(token)
    })

    it('keeps another user from touching my link', async () => {
        const cookie = await seeded()
        const other = await signIn()
        const { token } = await share(cookie, 'a')

        await call(`/api/shares/${token}`, authed(other.cookie, { method: 'DELETE' }))
        const refresh = await call(
            `/api/shares/${token}/refresh`,
            authed(other.cookie, { method: 'POST' })
        )
        const relabel = await call(
            `/api/shares/${token}`,
            authed(other.cookie, { method: 'PATCH', json: { note: 'mine now' } })
        )
        expect(refresh.status).toBe(404)
        expect(relabel.status).toBe(404)
        expect((await call(`/api/shared/${token}`)).status).toBe(200)
        expect(await listShares(other.cookie)).toEqual([])
        expect((await listShares(cookie))[0]?.note).toBe('')
    })

    it('caps the number of live links per account', async () => {
        const { cookie } = await signIn()
        const drafts = Array.from({ length: 21 }, (_, i) => draft(`d${i}`, 1000))
        await putLibrary(cookie, { currentId: 'd0', drafts })
        for (let i = 0; i < 20; i++) await share(cookie, `d${i}`)

        const over = await call(
            '/api/shares',
            authed(cookie, { method: 'POST', json: { draftId: 'd20' } })
        )
        expect(over.status).toBe(409)
    })

    it('needs a session and the app origin for writes', async () => {
        const cookie = await seeded()
        expect((await call('/api/shares')).status).toBe(401)
        const crossSite = await call('/api/shares', {
            method: 'POST',
            headers: { cookie, origin: 'https://evil.example', 'content-type': 'application/json' },
            body: JSON.stringify({ draftId: 'a' })
        })
        expect(crossSite.status).toBe(403)
    })

    it('rejects malformed tokens without touching the database', async () => {
        expect((await call('/api/shared/short')).status).toBe(404)
        expect((await call(`/api/shared/${'x'.repeat(41)}`)).status).toBe(404)
        expect((await call('/api/shared/has-dash-in-it-1234')).status).toBe(404)
    })

    it('rate-limits the public route per client', async () => {
        const headers = { 'cf-connecting-ip': '203.0.113.7' }
        let limited: Response | undefined
        for (let i = 0; i < 61; i++) {
            const response = await call('/api/shared/nonexistenttoken0000', { headers })
            if (response.status === 429) {
                limited = response
                break
            }
        }
        expect(limited?.status).toBe(429)
        expect(limited?.headers.get('retry-after')).toBe('60')
        expect(
            (
                await call('/api/shared/nonexistenttoken0000', {
                    headers: { 'cf-connecting-ip': '203.0.113.8' }
                })
            ).status
        ).toBe(404)
    })
})
