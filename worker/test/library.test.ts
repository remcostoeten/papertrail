import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { authed, call, draft, putLibrary, readLibrary, signIn } from './helpers'

const DAY = 24 * 60 * 60 * 1000

function ids(rows: { id: string }[]): string[] {
    return rows.map(row => row.id).sort()
}

describe('PUT /api/library', () => {
    it('stores drafts and the current pointer, and reads them back', async () => {
        const { cookie } = await signIn()
        const response = await putLibrary(cookie, {
            currentId: 'b',
            drafts: [draft('a', 1000), draft('b', 2000)]
        })
        expect(response.status).toBe(204)

        const library = await readLibrary(cookie)
        expect(library.currentId).toBe('b')
        expect(ids(library.drafts)).toEqual(['a', 'b'])
        expect(library.drafts.find(d => d.id === 'a')?.data).toEqual({ title: 'a' })
        expect(library.deleted).toEqual([])
    })

    it('round-trips revision history and recoverable deleted drafts', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        const live = {
            ...draft('a', now),
            revisions: [
                { id: 'r1', at: now - 1000, label: 'Before tailoring', data: { title: 'earlier' } }
            ]
        }
        const removed = draft('gone', now - 2000)
        await putLibrary(cookie, {
            currentId: 'a',
            drafts: [live],
            deleted: [{ id: 'gone', at: now, draft: removed }]
        })

        const library = await readLibrary(cookie)
        expect(library.drafts[0]?.revisions).toEqual(live.revisions)
        expect(library.deleted[0]?.draft).toEqual(removed)
    })

    it('never deletes by absence: a device that does not know a draft leaves it alone', async () => {
        const { cookie } = await signIn()
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', 1000), draft('b', 1000)] })
        await putLibrary(cookie, { currentId: 'b', drafts: [draft('b', 1500)] })

        const library = await readLibrary(cookie)
        expect(ids(library.drafts)).toEqual(['a', 'b'])
    })

    it('keeps the newer copy when two devices upload the same draft', async () => {
        const { cookie } = await signIn()
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', 2000, { v: 'new' })] })
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', 1000, { v: 'old' })] })

        const [row] = (await readLibrary(cookie)).drafts
        expect(row?.updated).toBe(2000)
        expect(row?.data).toEqual({ title: 'a', v: 'new' })
    })

    it('a tombstone deletes the draft and is handed back to other devices', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, {
            currentId: 'a',
            drafts: [draft('a', now - 5000), draft('b', now - 5000)]
        })
        await putLibrary(cookie, {
            currentId: 'b',
            drafts: [draft('b', now - 5000)],
            deleted: [{ id: 'a', at: now - 1000 }]
        })

        const library = await readLibrary(cookie)
        expect(ids(library.drafts)).toEqual(['b'])
        expect(library.deleted).toEqual([{ id: 'a', at: now - 1000 }])
    })

    it('a stale device re-uploading a deleted draft does not resurrect it', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', now - 5000)] })
        await putLibrary(cookie, {
            currentId: '',
            drafts: [],
            deleted: [{ id: 'a', at: now - 1000 }]
        })
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', now - 5000)] })

        const library = await readLibrary(cookie)
        expect(library.drafts).toEqual([])
        expect(library.deleted).toEqual([{ id: 'a', at: now - 1000 }])
    })

    it('an edit made after the delete wins over the tombstone', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', now - 5000)] })
        await putLibrary(cookie, {
            currentId: '',
            drafts: [],
            deleted: [{ id: 'a', at: now - 2000 }]
        })
        await putLibrary(cookie, {
            currentId: 'a',
            drafts: [draft('a', now - 1000, { v: 'revived' })]
        })

        const library = await readLibrary(cookie)
        expect(library.drafts.map(d => d.data)).toEqual([{ title: 'a', v: 'revived' }])
        expect(library.deleted).toEqual([])
    })

    it('ignores a tombstone older than the draft it names, even in the same upload', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, {
            currentId: 'a',
            drafts: [draft('a', now - 1000)],
            deleted: [{ id: 'a', at: now - 2000 }]
        })

        const library = await readLibrary(cookie)
        expect(ids(library.drafts)).toEqual(['a'])
        expect(library.deleted).toEqual([])
    })

    it('a stale tombstone cannot bury a draft already newer on the server', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, { currentId: 'a', drafts: [draft('a', now - 1000)] })
        await putLibrary(cookie, {
            currentId: '',
            drafts: [],
            deleted: [{ id: 'a', at: now - 2000 }]
        })

        const library = await readLibrary(cookie)
        expect(ids(library.drafts)).toEqual(['a'])
        expect(library.deleted).toEqual([])
    })

    it('keeps only the latest tombstone per id', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, {
            currentId: '',
            drafts: [],
            deleted: [
                { id: 'a', at: now - 3000 },
                { id: 'a', at: now - 1000 },
                { id: 'a', at: now - 2000 }
            ]
        })

        expect((await readLibrary(cookie)).deleted).toEqual([{ id: 'a', at: now - 1000 }])
    })

    it('drops tombstones older than ninety days instead of storing them', async () => {
        const { cookie } = await signIn()
        const now = Date.now()
        await putLibrary(cookie, {
            currentId: '',
            drafts: [],
            deleted: [{ id: 'ancient', at: now - 91 * DAY }]
        })

        expect((await readLibrary(cookie)).deleted).toEqual([])
    })

    it('sweeps graves that have aged out since they were written', async () => {
        const { cookie, userId } = await signIn()
        const now = Date.now()
        await env.DB.prepare(
            `INSERT INTO drafts (user_id, id, name, updated_at, data, deleted_at)
         VALUES (?, 'old', '', ?, '{}', ?)`
        )
            .bind(userId, now - 100 * DAY, now - 100 * DAY)
            .run()
        await putLibrary(cookie, { currentId: '', drafts: [] })

        const rows = await env.DB.prepare('SELECT id FROM drafts WHERE user_id = ?')
            .bind(userId)
            .all<{ id: string }>()
        expect(rows.results).toEqual([])
    })

    it('keeps libraries apart per user', async () => {
        const mine = await signIn()
        const theirs = await signIn()
        await putLibrary(mine.cookie, { currentId: 'a', drafts: [draft('a', 1000)] })
        await putLibrary(theirs.cookie, { currentId: 'z', drafts: [draft('z', 1000)] })

        expect(ids((await readLibrary(mine.cookie)).drafts)).toEqual(['a'])
        expect(ids((await readLibrary(theirs.cookie)).drafts)).toEqual(['z'])
    })

    it('rejects a malformed library', async () => {
        const { cookie } = await signIn()
        const bad = [
            { currentId: 'a' },
            { currentId: 'a', drafts: [{ id: 'a', name: 'x', updated: 'soon', data: {} }] },
            { currentId: 'a', drafts: [], deleted: [{ id: 'a' }] },
            { currentId: 'a', drafts: [], deleted: 'all' },
            {
                currentId: 'a',
                drafts: [{ ...draft('a', 1000), revisions: [{ id: 'r1', at: 'soon', data: {} }] }]
            }
        ]
        for (const library of bad) {
            const response = await putLibrary(cookie, library)
            expect(response.status).toBe(400)
        }
    })

    it('refuses a write from another origin', async () => {
        const { cookie } = await signIn()
        const response = await call('/api/library', {
            method: 'PUT',
            headers: {
                cookie,
                origin: 'https://evil.example',
                'content-type': 'application/json'
            },
            body: JSON.stringify({ library: { currentId: '', drafts: [] } })
        })
        expect(response.status).toBe(403)
    })

    it('needs a live session', async () => {
        expect((await call('/api/library')).status).toBe(401)
        expect((await call('/api/library', authed('papertrail_session=nope'))).status).toBe(401)
    })
})
