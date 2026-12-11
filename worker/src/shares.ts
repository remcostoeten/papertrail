import { type Env } from './env'
import { json, tokenAlphabet } from './http'
import { type DraftRow } from './library'

type ShareRow = {
    created_at: number
    draft_id: string
    last_viewed_at: number | null
    name: string
    note: string | null
    token: string
    updated_at: number
    views: number
}

const shareLimit = 20

function shareToken(): string {
    const raw = crypto.getRandomValues(new Uint8Array(22))
    return Array.from(raw, byte => tokenAlphabet[byte % tokenAlphabet.length]).join('')
}

const shareColumns = `token, draft_id, name, note, created_at, updated_at, views, last_viewed_at`

function shareView(row: ShareRow): unknown {
    return {
        token: row.token,
        draftId: row.draft_id,
        name: row.name,
        note: row.note ?? '',
        created: row.created_at,
        updated: row.updated_at,
        views: row.views,
        lastViewed: row.last_viewed_at
    }
}

export async function listShares(userId: string, env: Env): Promise<Response> {
    const rows = await env.DB.prepare(
        `SELECT ${shareColumns} FROM shares WHERE user_id = ? AND revoked_at IS NULL
       ORDER BY created_at DESC`
    )
        .bind(userId)
        .all<ShareRow>()
    return json({ shares: rows.results.map(shareView) })
}

async function liveDraft(userId: string, draftId: string, env: Env): Promise<DraftRow | null> {
    const row = await env.DB.prepare(
        `SELECT id, name, updated_at, data, deleted_at FROM drafts
       WHERE user_id = ? AND id = ? AND deleted_at IS NULL`
    )
        .bind(userId, draftId)
        .first<DraftRow>()
    return row ?? null
}

export async function createShare(request: Request, userId: string, env: Env): Promise<Response> {
    const payload = await request.json<{ draftId?: unknown; note?: unknown }>()
    const draftId = typeof payload?.draftId === 'string' ? payload.draftId : ''
    const note = typeof payload?.note === 'string' ? payload.note.slice(0, 200) : ''
    if (!draftId) return json({ error: 'Missing draftId' }, { status: 400 })

    // One live link per draft: sharing a draft twice should hand back the URL already in circulation.
    const existing = await env.DB.prepare(
        `SELECT ${shareColumns} FROM shares WHERE user_id = ? AND draft_id = ? AND revoked_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
        .bind(userId, draftId)
        .first<ShareRow>()
    if (existing) return json({ share: shareView(existing) })

    const active = await env.DB.prepare(
        'SELECT COUNT(*) AS total FROM shares WHERE user_id = ? AND revoked_at IS NULL'
    )
        .bind(userId)
        .first<{ total: number }>()
    if ((active?.total ?? 0) >= shareLimit) {
        return json({ error: 'Too many active links' }, { status: 409 })
    }

    const draft = await liveDraft(userId, draftId, env)
    if (!draft) return json({ error: 'No such draft' }, { status: 404 })

    const now = Date.now()
    const token = shareToken()
    await env.DB.prepare(
        `INSERT INTO shares (token, user_id, draft_id, name, note, data, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
        .bind(token, userId, draftId, draft.name, note, draft.data, now, now)
        .run()

    return json({
        share: shareView({
            token,
            draft_id: draftId,
            name: draft.name,
            note,
            created_at: now,
            updated_at: now,
            views: 0,
            last_viewed_at: null
        })
    })
}

/** Re-snapshots the link against the draft as it stands now, keeping the URL people already have. */
export async function refreshShare(token: string, userId: string, env: Env): Promise<Response> {
    const share = await env.DB.prepare(
        'SELECT draft_id FROM shares WHERE token = ? AND user_id = ? AND revoked_at IS NULL'
    )
        .bind(token, userId)
        .first<{ draft_id: string }>()
    if (!share) return json({ error: 'No such link' }, { status: 404 })

    const draft = await liveDraft(userId, share.draft_id, env)
    if (!draft) return json({ error: 'No such draft' }, { status: 404 })

    const now = Date.now()
    await env.DB.prepare('UPDATE shares SET name = ?, data = ?, updated_at = ? WHERE token = ?')
        .bind(draft.name, draft.data, now, token)
        .run()
    return json({ updated: now })
}

/** The note is a private label for the owner ("Bol.com, 3 Sept"); the viewer never sees it. */
export async function relabelShare(
    request: Request,
    token: string,
    userId: string,
    env: Env
): Promise<Response> {
    const payload = await request.json<{ note?: unknown }>()
    if (typeof payload?.note !== 'string') return json({ error: 'Missing note' }, { status: 400 })
    const note = payload.note.trim().slice(0, 200)
    const result = await env.DB.prepare(
        'UPDATE shares SET note = ? WHERE token = ? AND user_id = ? AND revoked_at IS NULL'
    )
        .bind(note, token, userId)
        .run()
    if (!result.meta.changes) return json({ error: 'No such link' }, { status: 404 })
    return json({ note })
}

export async function revokeShare(token: string, userId: string, env: Env): Promise<Response> {
    await env.DB.prepare(
        'UPDATE shares SET revoked_at = ? WHERE token = ? AND user_id = ? AND revoked_at IS NULL'
    )
        .bind(Date.now(), token, userId)
        .run()
    return new Response(null, { status: 204 })
}

export type PublicShare = {
    data: string
    expires_at: number | null
    name: string
    updated_at: number
}

export async function publicShare(token: string, env: Env): Promise<PublicShare | null> {
    if (!/^[0-9A-Za-z]{16,40}$/.test(token)) return null
    const row = await env.DB.prepare(
        `SELECT name, data, updated_at, expires_at FROM shares
       WHERE token = ? AND revoked_at IS NULL`
    )
        .bind(token)
        .first<PublicShare>()
    if (!row) return null
    if (row.expires_at !== null && row.expires_at <= Date.now()) return null
    return row
}

/**
 * The public share route is the one unauthenticated path that reaches D1, so it is the one
 * place a scraper could guess tokens or hammer the database from. Budget is per client IP.
 */
export async function overSharedLimit(request: Request, env: Env): Promise<boolean> {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown'
    const { success } = await env.SHARED_RATE_LIMIT.limit({ key })
    return !success
}

const reportedKinds = ['open', 'download', 'copy', 'print'] as const
type EventKind = (typeof reportedKinds)[number]
const eventHistory = 200

export function isReportedKind(value: unknown): value is EventKind {
    return typeof value === 'string' && (reportedKinds as readonly string[]).includes(value)
}

/** Where a reader arrived from, kept as a bare host: the path could carry anything. */
function referrerHost(request: Request): string | null {
    const raw = request.headers.get('referer')
    if (!raw) return null
    try {
        const host = new URL(raw).host
        return host && host !== new URL(request.url).host ? host.slice(0, 120) : null
    } catch {
        return null
    }
}

/**
 * The activity log behind the owner's counter. It records what happened, roughly where from
 * and nothing about who: no IP, no user agent, no cookie. The trailing delete keeps a hot
 * link from growing without bound, so a link's history is its last {@link eventHistory} events.
 */
export function recordEvent(
    token: string,
    kind: EventKind,
    request: Request,
    env: Env,
    ctx: ExecutionContext
): void {
    const now = Date.now()
    const country = (request.cf?.country as string | undefined) ?? null
    const statements = [
        env.DB.prepare(
            'INSERT INTO share_events (token, at, kind, country, referrer) VALUES (?, ?, ?, ?, ?)'
        ).bind(token, now, kind, country, referrerHost(request)),
        env.DB.prepare(
            `DELETE FROM share_events WHERE token = ? AND id NOT IN
         (SELECT id FROM share_events WHERE token = ? ORDER BY at DESC LIMIT ?)`
        ).bind(token, token, eventHistory)
    ]
    if (kind === 'open') {
        statements.unshift(
            env.DB.prepare(
                'UPDATE shares SET views = views + 1, last_viewed_at = ? WHERE token = ?'
            ).bind(now, token)
        )
    }
    ctx.waitUntil(env.DB.batch(statements).then(() => undefined))
}

type EventRow = {
    at: number
    country: string | null
    kind: string
    referrer: string | null
}

export async function shareActivity(token: string, userId: string, env: Env): Promise<Response> {
    const owned = await env.DB.prepare(
        'SELECT token FROM shares WHERE token = ? AND user_id = ? AND revoked_at IS NULL'
    )
        .bind(token, userId)
        .first<{ token: string }>()
    if (!owned) return json({ error: 'No such link' }, { status: 404 })

    const rows = await env.DB.prepare(
        'SELECT at, kind, country, referrer FROM share_events WHERE token = ? ORDER BY at DESC LIMIT ?'
    )
        .bind(token, eventHistory)
        .all<EventRow>()

    return json({
        events: rows.results.map(row => ({
            at: row.at,
            kind: row.kind,
            country: row.country ?? '',
            referrer: row.referrer ?? ''
        }))
    })
}
