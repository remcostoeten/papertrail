import { createProxy } from '@spoar/sdk/proxy'
import {
    isHtmlPage,
    localeRedirect,
    localizeHtml,
    pageRoute,
    pickLocale,
    withoutValidators
} from './locale'

const ANALYTICS_API = 'https://api.analytics.remcostoeten.nl'

export type Env = {
    APP_ORIGIN: string
    ASSETS: Fetcher
    DB: D1Database
    EMAIL_FROM?: string
    GITHUB_CLIENT_ID?: string
    GITHUB_CLIENT_SECRET?: string
    GOOGLE_CLIENT_ID?: string
    GOOGLE_CLIENT_SECRET?: string
    /** The analytics project's secret key; `/_ra` forwards browser events with it. */
    RA_SECRET?: string
    /**
     * Hostnames the Worker answers on but does not serve, comma-separated: every request to one
     * is 301'd to `APP_ORIGIN`, path and query intact. Deliberately direction-neutral — it holds
     * whichever of the attached domains are not canonical, so changing which domain is primary is
     * a swap of this and `APP_ORIGIN` rather than a code change. Production needs
     * `run_worker_first` for the redirect to fire on static paths, which the assets binding would
     * otherwise answer without ever invoking the Worker.
     */
    REDIRECT_HOST?: string
    RESEND_API_KEY?: string
    SHARED_RATE_LIMIT: RateLimit
}

export type OAuthProvider = 'google' | 'github'

/** `email` is the magic link: no authorize URL, no client, but an identity row like any other. */
export type Provider = OAuthProvider | 'email'

/**
 * What a provider tells us about the person, once its own checks have passed. `name` is absent
 * when the provider has none to give — a magic link proves an address and nothing else — and
 * absent must never overwrite a name some other provider already supplied.
 */
export type Profile = {
    email: string
    name?: string
    picture?: string
    subject: string
}

type OAuthClient = {
    id: string
    secret: string
}

type Account = {
    email: string
    name: string
    picture?: string
}

type Session = Account & {
    id: string
}

type GoogleClaims = {
    aud: string
    email: string
    email_verified: boolean
    exp: number
    iss: string
    name?: string
    picture?: string
    sub: string
}

type GithubUser = {
    avatar_url?: string
    id: number
    login: string
    name?: string | null
}

type GithubEmail = {
    email: string
    primary: boolean
    verified: boolean
}

type JwtHeader = {
    alg: string
    kid: string
}

type GoogleJwk = JsonWebKey & {
    kid?: string
}

type LibraryDraft = {
    id: string
    name: string
    updated: number
    data: unknown
    revisions?: Revision[]
}

type Revision = {
    id: string
    at: number
    data: unknown
    label?: string
}

type Tombstone = {
    id: string
    at: number
    draft?: LibraryDraft
}

type Library = {
    currentId: string
    drafts: LibraryDraft[]
    deleted?: Tombstone[]
}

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

type UserRow = {
    email: string
    id: string
    name: string
    picture: string | null
}

type DraftRow = {
    data: string
    deleted_at: number | null
    id: string
    name: string
    updated_at: number
    revisions: string | null
    deleted_draft: string | null
}

const oauthProviders: OAuthProvider[] = ['google', 'github']
const sessionLifetime = 30 * 24 * 60 * 60 * 1000
const loginTokenLifetime = 15 * 60 * 1000
/** One live link per address at a time, so the form cannot be pointed at someone as a mail cannon. */
const loginTokenCooldown = 60 * 1000
const tombstoneLifetime = 90 * 24 * 60 * 60 * 1000
const shareLimit = 20
const tokenAlphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const textEncoder = new TextEncoder()

function json(data: unknown, init?: ResponseInit): Response {
    const headers = new Headers(init?.headers)
    headers.set('content-type', 'application/json; charset=utf-8')
    return new Response(JSON.stringify(data), { ...init, headers })
}

function redirect(location: string, headers?: HeadersInit): Response {
    return new Response(null, { status: 302, headers: { location, ...headers } })
}

function redirectWithCookies(location: string, cookies: string[]): Response {
    const headers = new Headers({ location })
    cookies.forEach(value => headers.append('set-cookie', value))
    return new Response(null, { status: 302, headers })
}

function parseCookies(request: Request): Map<string, string> {
    const values = new Map<string, string>()
    const header = request.headers.get('cookie')
    if (!header) return values

    header.split(';').forEach(part => {
        const [name, ...value] = part.trim().split('=')
        if (!name || value.length === 0) return
        values.set(name, decodeURIComponent(value.join('=')))
    })
    return values
}

function cookie(
    name: string,
    value: string,
    request: Request,
    options?: { maxAge?: number }
): string {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
    const maxAge = options?.maxAge === undefined ? '' : `; Max-Age=${options.maxAge}`
    return `${name}=${encodeURIComponent(value)}; HttpOnly; Path=/; SameSite=Lax${secure}${maxAge}`
}

function appUrl(env: Env, path: string): URL {
    return new URL(path, env.APP_ORIGIN)
}

function bytes(value: string): Uint8Array {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const binary = atob(padded)
    return Uint8Array.from(binary, character => character.charCodeAt(0))
}

function decodeJson<T>(value: string): T {
    return JSON.parse(new TextDecoder().decode(bytes(value))) as T
}

function googleKeys(value: unknown): GoogleJwk[] {
    if (!value || typeof value !== 'object' || !Array.isArray((value as { keys?: unknown }).keys))
        return []
    return (value as { keys: GoogleJwk[] }).keys
}

function tokenField(value: unknown, field: 'id_token' | 'access_token'): string | null {
    if (!value || typeof value !== 'object') return null
    const token = (value as Record<string, unknown>)[field]
    return typeof token === 'string' && token ? token : null
}

async function verifyGoogleIdToken(
    idToken: string,
    client: OAuthClient
): Promise<GoogleClaims | null> {
    const [encodedHeader, encodedClaims, encodedSignature, ...extra] = idToken.split('.')
    if (!encodedHeader || !encodedClaims || !encodedSignature || extra.length > 0) return null

    let header: JwtHeader
    let claims: GoogleClaims
    try {
        header = decodeJson<JwtHeader>(encodedHeader)
        claims = decodeJson<GoogleClaims>(encodedClaims)
    } catch {
        return null
    }

    if (header.alg !== 'RS256' || !header.kid) return null
    if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) return null
    if (claims.aud !== client.id || claims.exp * 1000 <= Date.now()) return null
    if (!claims.sub || !claims.email || !claims.email_verified) return null

    const keysResponse = await fetch('https://www.googleapis.com/oauth2/v3/certs')
    if (!keysResponse.ok) return null
    const jwk = googleKeys(await keysResponse.json()).find(key => key.kid === header.kid)
    if (!jwk) return null

    const key = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
    )
    const signed = textEncoder.encode(`${encodedHeader}.${encodedClaims}`)
    const valid = await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        key,
        Uint8Array.from(bytes(encodedSignature)),
        signed
    )
    return valid ? claims : null
}

async function sessionFor(request: Request, env: Env): Promise<Session | null> {
    const id = parseCookies(request).get('papertrail_session')
    if (!id) return null

    const row = await env.DB.prepare(
        `SELECT users.id, users.email, users.name, users.picture
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.id = ? AND sessions.expires_at > ?`
    )
        .bind(id, Date.now())
        .first<UserRow>()
    if (!row) return null
    return { id: row.id, email: row.email, name: row.name, picture: row.picture ?? undefined }
}

function account(session: Session): Account {
    return { email: session.email, name: session.name, picture: session.picture }
}

function isSameOrigin(request: Request, env: Env): boolean {
    const origin = request.headers.get('origin')
    return !origin || origin === env.APP_ORIGIN
}

function isRevisions(value: unknown): value is Revision[] {
    if (value === undefined) return true
    if (!Array.isArray(value) || value.length > 30) return false
    return value.every(revision => {
        const entry = revision as Revision
        return (
            typeof entry?.id === 'string' &&
            typeof entry.at === 'number' &&
            Number.isFinite(entry.at) &&
            entry.data !== null &&
            typeof entry.data === 'object' &&
            (entry.label === undefined || typeof entry.label === 'string')
        )
    })
}

function isLibraryDraft(value: unknown): value is LibraryDraft {
    const draft = value as LibraryDraft
    return (
        typeof draft?.id === 'string' &&
        typeof draft.name === 'string' &&
        typeof draft.updated === 'number' &&
        Number.isFinite(draft.updated) &&
        draft.data !== null &&
        typeof draft.data === 'object' &&
        isRevisions(draft.revisions)
    )
}

function isTombstones(value: unknown): value is Tombstone[] {
    if (value === undefined) return true
    if (!Array.isArray(value)) return false
    return value.every(stone => {
        const tombstone = stone as Tombstone
        return (
            typeof tombstone?.id === 'string' &&
            typeof tombstone.at === 'number' &&
            Number.isFinite(tombstone.at) &&
            (tombstone.draft === undefined || isLibraryDraft(tombstone.draft))
        )
    })
}

function isLibrary(value: unknown): value is Library {
    if (!value || typeof value !== 'object') return false
    const library = value as Library
    if (typeof library.currentId !== 'string' || !Array.isArray(library.drafts)) return false
    if (!isTombstones(library.deleted)) return false
    return library.drafts.every(isLibraryDraft)
}

function libraryFromPayload(value: unknown): Library | null {
    if (!value || typeof value !== 'object') return null
    const library = (value as { library?: unknown }).library
    return isLibrary(library) ? library : null
}

async function readLibrary(userId: string, env: Env): Promise<Library> {
    const [draftResult, state] = await env.DB.batch([
        env.DB.prepare(
            `SELECT id, name, updated_at, data, deleted_at, revisions, deleted_draft
         FROM drafts WHERE user_id = ?`
        ).bind(userId),
        env.DB.prepare('SELECT current_draft_id FROM library_state WHERE user_id = ?').bind(userId)
    ])
    const rows = (draftResult?.results ?? []) as DraftRow[]
    const current = state?.results[0] as { current_draft_id?: string } | undefined
    const live = rows.filter(row => row.deleted_at === null)
    return {
        currentId: current?.current_draft_id ?? '',
        drafts: live.map(row => ({
            id: row.id,
            name: row.name,
            updated: row.updated_at,
            data: JSON.parse(row.data) as unknown,
            revisions: row.revisions ? (JSON.parse(row.revisions) as Revision[]) : undefined
        })),
        deleted: rows
            .filter(row => row.deleted_at !== null)
            .map(row => ({
                id: row.id,
                at: row.deleted_at as number,
                draft: row.deleted_draft
                    ? (JSON.parse(row.deleted_draft) as LibraryDraft)
                    : undefined
            }))
    }
}

/**
 * Drafts are never removed by absence: a client only ever knows about its own library, so
 * a missing id means "not on this device", not "deleted". Only an explicit tombstone deletes.
 */
async function saveLibrary(userId: string, library: Library, env: Env): Promise<void> {
    const now = Date.now()
    const graves = new Map<string, Tombstone>()
    ;(library.deleted ?? []).forEach(stone => {
        const seen = graves.get(stone.id)
        if (!seen || stone.at > seen.at || (stone.at === seen.at && stone.draft && !seen.draft)) {
            graves.set(stone.id, stone)
        }
    })

    const statements: D1PreparedStatement[] = []
    library.drafts.forEach(draft => {
        const buried = graves.get(draft.id)
        if (buried && buried.at >= draft.updated) return
        statements.push(
            env.DB.prepare(
                `INSERT INTO drafts (
           user_id, id, name, updated_at, data, deleted_at, revisions, deleted_draft
         ) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             updated_at = excluded.updated_at,
             data = excluded.data,
             deleted_at = NULL,
             revisions = excluded.revisions,
             deleted_draft = NULL
           WHERE excluded.updated_at >= drafts.updated_at`
            ).bind(
                userId,
                draft.id,
                draft.name,
                draft.updated,
                JSON.stringify(draft.data),
                draft.revisions ? JSON.stringify(draft.revisions) : null
            )
        )
    })

    graves.forEach((stone, id) => {
        if (now - stone.at >= tombstoneLifetime) return
        statements.push(
            env.DB.prepare(
                `INSERT INTO drafts (user_id, id, name, updated_at, data, deleted_at, deleted_draft)
           VALUES (?, ?, '', ?, '{}', ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = '',
             data = '{}',
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at,
             deleted_draft = excluded.deleted_draft
           WHERE excluded.deleted_at >= drafts.updated_at`
            ).bind(userId, id, stone.at, stone.at, stone.draft ? JSON.stringify(stone.draft) : null)
        )
    })

    // A dangling pointer is harmless: the client falls back to its first draft when it cannot
    // resolve this id, so it stays a hint rather than something worth guarding here.
    statements.push(
        env.DB.prepare(
            `INSERT INTO library_state (user_id, current_draft_id) VALUES (?, ?)
         ON CONFLICT(user_id) DO UPDATE SET current_draft_id = excluded.current_draft_id`
        ).bind(userId, library.currentId),
        env.DB.prepare('DELETE FROM drafts WHERE user_id = ? AND deleted_at < ?').bind(
            userId,
            now - tombstoneLifetime
        )
    )
    await env.DB.batch(statements)
}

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

async function listShares(userId: string, env: Env): Promise<Response> {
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

async function createShare(request: Request, userId: string, env: Env): Promise<Response> {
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
async function refreshShare(token: string, userId: string, env: Env): Promise<Response> {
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
async function relabelShare(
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

async function revokeShare(token: string, userId: string, env: Env): Promise<Response> {
    await env.DB.prepare(
        'UPDATE shares SET revoked_at = ? WHERE token = ? AND user_id = ? AND revoked_at IS NULL'
    )
        .bind(Date.now(), token, userId)
        .run()
    return new Response(null, { status: 204 })
}

type PublicShare = {
    data: string
    expires_at: number | null
    name: string
    updated_at: number
}

async function publicShare(token: string, env: Env): Promise<PublicShare | null> {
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
async function overSharedLimit(request: Request, env: Env): Promise<boolean> {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown'
    const { success } = await env.SHARED_RATE_LIMIT.limit({ key })
    return !success
}

/**
 * Every accepted send spends part of a finite monthly mail quota, so the budget is per client IP
 * rather than per address — otherwise one caller walking a word list drains it for everyone.
 */
async function overLoginLimit(request: Request, env: Env): Promise<boolean> {
    const client = request.headers.get('cf-connecting-ip') ?? 'unknown'
    const { success } = await env.SHARED_RATE_LIMIT.limit({ key: `login:${client}` })
    return !success
}

const reportedKinds = ['open', 'download', 'copy', 'print'] as const
type EventKind = (typeof reportedKinds)[number]
const eventHistory = 200

function isReportedKind(value: unknown): value is EventKind {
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
function recordEvent(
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

async function shareActivity(token: string, userId: string, env: Env): Promise<Response> {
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

function isOAuthProvider(value: string): value is OAuthProvider {
    return (oauthProviders as string[]).includes(value)
}

function clientFor(provider: OAuthProvider, env: Env): OAuthClient | null {
    const id = provider === 'google' ? env.GOOGLE_CLIENT_ID : env.GITHUB_CLIENT_ID
    const secret = provider === 'google' ? env.GOOGLE_CLIENT_SECRET : env.GITHUB_CLIENT_SECRET
    return id && secret ? { id, secret } : null
}

function mailer(env: Env): { from: string; key: string } | null {
    return env.RESEND_API_KEY && env.EMAIL_FROM
        ? { from: env.EMAIL_FROM, key: env.RESEND_API_KEY }
        : null
}

/** A provider with no credentials configured is not offered, so the UI cannot lead into a dead end. */
function configuredProviders(env: Env): Provider[] {
    const configured: Provider[] = oauthProviders.filter(
        provider => clientFor(provider, env) !== null
    )
    if (mailer(env)) configured.push('email')
    return configured
}

/**
 * Google's redirect URI was registered before there was a second provider and is left alone;
 * new providers get the per-provider path their own consoles default to.
 */
function callbackUrl(provider: OAuthProvider, env: Env): string {
    return appUrl(
        env,
        provider === 'google' ? '/api/auth/callback' : `/api/auth/callback/${provider}`
    ).toString()
}

function authorizeUrl(
    provider: OAuthProvider,
    client: OAuthClient,
    state: string,
    env: Env
): string {
    const authorize = new URL(
        provider === 'google'
            ? 'https://accounts.google.com/o/oauth2/v2/auth'
            : 'https://github.com/login/oauth/authorize'
    )
    authorize.searchParams.set('client_id', client.id)
    authorize.searchParams.set('redirect_uri', callbackUrl(provider, env))
    authorize.searchParams.set('state', state)
    authorize.searchParams.set(
        'scope',
        provider === 'google' ? 'openid email profile' : 'read:user user:email'
    )
    if (provider === 'google') {
        authorize.searchParams.set('response_type', 'code')
        authorize.searchParams.set('prompt', 'select_account')
    }
    return authorize.toString()
}

/** The cookie carries the provider as well as the nonce, so the callback knows who is answering. */
function startAuth(provider: OAuthProvider, request: Request, env: Env): Response {
    const client = clientFor(provider, env)
    if (!client) return redirect(appUrl(env, '/app').toString())

    const nonce = crypto.randomUUID()
    return redirect(authorizeUrl(provider, client, nonce, env), {
        'set-cookie': cookie('papertrail_oauth_state', `${provider}:${nonce}`, request, {
            maxAge: 600
        })
    })
}

async function googleProfile(code: string, client: OAuthClient, env: Env): Promise<Profile | null> {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: client.id,
            client_secret: client.secret,
            code,
            grant_type: 'authorization_code',
            redirect_uri: callbackUrl('google', env)
        })
    })
    if (!tokenResponse.ok) return null

    const idToken = tokenField(await tokenResponse.json(), 'id_token')
    if (!idToken) return null
    const claims = await verifyGoogleIdToken(idToken, client)
    if (!claims) return null

    return {
        subject: claims.sub,
        email: claims.email,
        name: claims.name ?? claims.email,
        picture: claims.picture
    }
}

async function githubApi<T>(path: string, token: string): Promise<T | null> {
    const response = await fetch(`https://api.github.com${path}`, {
        headers: {
            accept: 'application/vnd.github+json',
            authorization: `Bearer ${token}`,
            'user-agent': 'papertrail'
        }
    })
    return response.ok ? await response.json() : null
}

/**
 * GitHub hands back no identity token, so the account comes from two calls. The email has to be
 * one GitHub itself marked verified: linking an unverified address to an existing account would
 * hand that account to whoever typed the address in.
 */
async function githubProfile(code: string, client: OAuthClient, env: Env): Promise<Profile | null> {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
            accept: 'application/json',
            'content-type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
            client_id: client.id,
            client_secret: client.secret,
            code,
            redirect_uri: callbackUrl('github', env)
        })
    })
    if (!tokenResponse.ok) return null

    const token = tokenField(await tokenResponse.json(), 'access_token')
    if (!token) return null

    const user = await githubApi<GithubUser>('/user', token)
    if (!user || typeof user.id !== 'number') return null

    const emails = await githubApi<GithubEmail[]>('/user/emails', token)
    if (!Array.isArray(emails)) return null
    const chosen =
        emails.find(entry => entry.primary && entry.verified) ??
        emails.find(entry => entry.verified)
    if (!chosen?.email) return null

    return {
        subject: String(user.id),
        email: chosen.email,
        name: user.name || user.login,
        picture: user.avatar_url
    }
}

function profileFor(
    provider: Provider,
    code: string,
    client: OAuthClient,
    env: Env
): Promise<Profile | null> {
    return provider === 'google'
        ? googleProfile(code, client, env)
        : githubProfile(code, client, env)
}

/**
 * Signing in with a second provider lands on the account that already owns the email rather than
 * starting an empty one — safe only because every profile that reaches here carries an address the
 * provider verified. An identity that already exists keeps the user it was first attached to, even
 * if the provider now reports some other email: re-pointing it would move the account to whoever
 * owns that address.
 */
export async function linkIdentity(
    provider: Provider,
    profile: Profile,
    env: Env
): Promise<string | null> {
    const now = Date.now()
    const email = profile.email.trim().toLowerCase()
    const name = profile.name ?? null
    const picture = profile.picture ?? null

    const known = await env.DB.prepare(
        'SELECT user_id FROM identities WHERE provider = ? AND subject = ?'
    )
        .bind(provider, profile.subject)
        .first<{ user_id: string }>()
    if (known) {
        await env.DB.prepare(
            `UPDATE users
         SET name = COALESCE(?, name), picture = COALESCE(?, picture), updated_at = ?
         WHERE id = ?`
        )
            .bind(name, picture, now, known.user_id)
            .run()
        return known.user_id
    }

    // `users.name` is NOT NULL, so a provider with no name to give needs something on the insert.
    // The conflict clause binds the raw nullable name instead of `excluded.name`, or that stand-in
    // would overwrite the real one an earlier provider already put on the account.
    const user = await env.DB.prepare(
        `INSERT INTO users (id, email, name, picture, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         name = COALESCE(?, users.name),
         picture = COALESCE(?, users.picture),
         updated_at = excluded.updated_at
       RETURNING id`
    )
        .bind(
            crypto.randomUUID(),
            email,
            name ?? email.split('@')[0],
            picture,
            now,
            now,
            name,
            picture
        )
        .first<{ id: string }>()
    if (!user) return null

    await env.DB.prepare(
        `INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (provider, subject) DO NOTHING`
    )
        .bind(provider, profile.subject, user.id, now)
        .run()
    return user.id
}

/**
 * Deliberately loose: the address is only ever a delivery target, and anything that survives this
 * and is not a real inbox simply never produces a sign-in. A stricter pattern would reject valid
 * addresses for no gain.
 */
function readEmail(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const address = value.trim().toLowerCase()
    if (address.length > 254 || !/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(address)) return null
    return address
}

function loginToken(): string {
    const raw = crypto.getRandomValues(new Uint8Array(32))
    return Array.from(raw, byte => tokenAlphabet[byte % tokenAlphabet.length]).join('')
}

async function tokenHash(token: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(token))
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function loginEmailBody(link: string): { html: string; text: string } {
    return {
        text: `Sign in to Papertrail:\n\n${link}\n\nThe link works once and expires in 15 minutes.\nIf you did not ask for it, ignore this email.`,
        html: `<p>Sign in to Papertrail:</p><p><a href="${link}">Sign in</a></p><p>The link works once and expires in 15 minutes. If you did not ask for it, ignore this email.</p>`
    }
}

/**
 * Resend over plain HTTP rather than an SDK: one POST is the whole integration, and the Worker
 * bundle stays dependency-free. A failed send leaves no row behind, so the address is free to
 * try again immediately instead of sitting out the cooldown for a mail that never left.
 */
async function sendLoginEmail(address: string, link: string, env: Env): Promise<boolean> {
    const post = mailer(env)
    if (!post) return false

    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            authorization: `Bearer ${post.key}`,
            'content-type': 'application/json'
        },
        body: JSON.stringify({
            from: post.from,
            to: [address],
            subject: 'Your Papertrail sign-in link',
            ...loginEmailBody(link)
        })
    }).catch(() => null)
    return response?.ok === true
}

/**
 * Always answers 204, whatever happened. Anything else — unknown address, send failure, cooldown
 * — would turn the form into an oracle for which emails have an account here.
 */
async function startEmailAuth(request: Request, env: Env): Promise<Response> {
    const accepted = new Response(null, { status: 204 })
    if (!mailer(env)) return accepted
    if (await overLoginLimit(request, env)) return accepted

    const payload = await request.json<{ email?: unknown }>().catch(() => null)
    const address = readEmail(payload?.email)
    if (!address) return accepted

    const now = Date.now()
    await env.DB.prepare('DELETE FROM login_tokens WHERE expires_at <= ?').bind(now).run()
    const recent = await env.DB.prepare(
        'SELECT created_at FROM login_tokens WHERE email = ? AND used_at IS NULL AND created_at > ?'
    )
        .bind(address, now - loginTokenCooldown)
        .first<{ created_at: number }>()
    if (recent) return accepted

    const token = loginToken()
    const link = appUrl(env, '/api/auth/email/callback')
    link.searchParams.set('token', token)
    if (!(await sendLoginEmail(address, link.toString(), env))) return accepted

    await env.DB.prepare(
        'INSERT INTO login_tokens (hash, email, created_at, expires_at) VALUES (?, ?, ?, ?)'
    )
        .bind(await tokenHash(token), address, now, now + loginTokenLifetime)
        .run()
    return accepted
}

/**
 * Spending the link is the single UPDATE: stamping `used_at` and reading the address back happen
 * in one statement, so a replay cannot slip between the check and the write.
 */
async function finishEmailAuth(request: Request, env: Env): Promise<Response> {
    const home = redirect(appUrl(env, '/app').toString())
    const token = new URL(request.url).searchParams.get('token')
    if (!token) return home

    const now = Date.now()
    const spent = await env.DB.prepare(
        `UPDATE login_tokens SET used_at = ?
       WHERE hash = ? AND used_at IS NULL AND expires_at > ?
       RETURNING email`
    )
        .bind(now, await tokenHash(token), now)
        .first<{ email: string }>()
    if (!spent) return home

    // The address is the subject: it is what the link proved, and it is stable across sends.
    const id = await linkIdentity('email', { email: spent.email, subject: spent.email }, env)
    if (!id) return home
    return redirectWithCookies(appUrl(env, '/app').toString(), [
        await startSession(id, request, env)
    ])
}

/** The one place a session is minted, so the magic link and the OAuth callback cannot drift apart. */
async function startSession(userId: string, request: Request, env: Env): Promise<string> {
    const now = Date.now()
    const sessionId = crypto.randomUUID()
    await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
        env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(
            sessionId,
            userId,
            now + sessionLifetime
        )
    ])
    return cookie('papertrail_session', sessionId, request, { maxAge: sessionLifetime / 1000 })
}

async function finishAuth(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const [provider, nonce] = (parseCookies(request).get('papertrail_oauth_state') ?? '').split(':')
    const clearState = cookie('papertrail_oauth_state', '', request, { maxAge: 0 })
    const home = redirect(appUrl(env, '/app').toString(), { 'set-cookie': clearState })

    if (!code || !state || !nonce || state !== nonce) return home
    if (!provider || !isOAuthProvider(provider)) return home
    const client = clientFor(provider, env)
    if (!client) return home

    const profile = await profileFor(provider, code, client, env)
    if (!profile) return home
    const id = await linkIdentity(provider, profile, env)
    if (!id) return home

    return redirectWithCookies(appUrl(env, '/app').toString(), [
        clearState,
        await startSession(id, request, env)
    ])
}

async function handleApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/auth/providers' && request.method === 'GET')
        return json({ providers: configuredProviders(env) })

    // A POST rather than the OAuth providers' GET redirect: nothing to redirect to, and the send
    // is a write. Same-origin only, so the send form stays this app's rather than anyone's.
    if (url.pathname === '/api/auth/email' && request.method === 'POST') {
        if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
        return startEmailAuth(request, env)
    }
    if (url.pathname === '/api/auth/email/callback' && request.method === 'GET')
        return finishEmailAuth(request, env)

    const startPath = /^\/api\/auth\/([a-z]+)$/.exec(url.pathname)?.[1]
    if (startPath && isOAuthProvider(startPath) && request.method === 'GET')
        return startAuth(startPath, request, env)
    if (/^\/api\/auth\/callback(\/[a-z]+)?$/.test(url.pathname) && request.method === 'GET')
        return finishAuth(request, env)
    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
        if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
        const id = parseCookies(request).get('papertrail_session')
        if (id) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
        return new Response(null, {
            status: 204,
            headers: { 'set-cookie': cookie('papertrail_session', '', request, { maxAge: 0 }) }
        })
    }

    // Public on purpose: an unguessable token is the whole credential. Everything below the
    // session check needs a signed-in user, so a shared link has to be answered here.
    const publicRoute = /^\/api\/shared\/([^/]+?)(\/event)?$/.exec(url.pathname)
    const publicToken = publicRoute?.[1]

    // What a reader did with the page, reported by the page itself. Same-origin only, so this
    // stays a channel for the share viewer rather than an open write into someone's log.
    if (publicToken && publicRoute?.[2] === '/event' && request.method === 'POST') {
        if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
        if (await overSharedLimit(request, env)) return new Response(null, { status: 429 })
        const payload = await request.json<{ kind?: unknown }>().catch(() => null)
        if (!isReportedKind(payload?.kind)) return json({ error: 'Unknown event' }, { status: 400 })
        if (!(await publicShare(publicToken, env))) return new Response(null, { status: 404 })
        recordEvent(publicToken, payload.kind, request, env, ctx)
        return new Response(null, { status: 204 })
    }

    if (publicToken && !publicRoute?.[2] && request.method === 'GET') {
        if (await overSharedLimit(request, env)) {
            return json(
                { error: 'Too many requests' },
                { status: 429, headers: { 'retry-after': '60' } }
            )
        }
        const share = await publicShare(publicToken, env)
        if (!share) return json({ error: 'Not found' }, { status: 404 })
        recordEvent(publicToken, 'open', request, env, ctx)
        return json(
            {
                name: share.name,
                updated: share.updated_at,
                data: JSON.parse(share.data) as unknown
            },
            {
                headers: {
                    'cache-control': 'private, no-store',
                    'x-robots-tag': 'noindex, nofollow'
                }
            }
        )
    }

    const session = await sessionFor(request, env)
    if (!session) return json({ error: 'Unauthorized' }, { status: 401 })

    if (url.pathname === '/api/auth/me' && request.method === 'GET')
        return json({ account: account(session) })
    if (url.pathname === '/api/account' && request.method === 'DELETE') {
        if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(session.id).run()
        return new Response(null, {
            status: 204,
            headers: { 'set-cookie': cookie('papertrail_session', '', request, { maxAge: 0 }) }
        })
    }
    if (url.pathname === '/api/library' && request.method === 'GET')
        return json({ library: await readLibrary(session.id, env) })
    if (url.pathname === '/api/library' && request.method === 'PUT') {
        if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
        const library = libraryFromPayload(await request.json())
        if (!library || library.drafts.length > 100) {
            return json({ error: 'Invalid library' }, { status: 400 })
        }
        await saveLibrary(session.id, library, env)
        return new Response(null, { status: 204 })
    }

    if (url.pathname === '/api/shares') {
        if (request.method === 'GET') return listShares(session.id, env)
        if (request.method === 'POST') {
            if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
            return createShare(request, session.id, env)
        }
    }

    const owned = /^\/api\/shares\/([^/]+?)(\/refresh|\/activity)?$/.exec(url.pathname)
    const token = owned?.[1]
    if (token) {
        if (owned?.[2] === '/activity' && request.method === 'GET')
            return shareActivity(token, session.id, env)
        if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
        if (owned?.[2] === '/refresh' && request.method === 'POST')
            return refreshShare(token, session.id, env)
        if (!owned?.[2] && request.method === 'PATCH')
            return relabelShare(request, token, session.id, env)
        if (!owned?.[2] && request.method === 'DELETE') return revokeShare(token, session.id, env)
    }

    return json({ error: 'Not found' }, { status: 404 })
}

/**
 * The person behind the snapshot, when the stored draft still looks like one. A share is a
 * frozen copy of whatever schema was current when it was minted, so nothing here may assume
 * a shape: a card built from a stale draft has to degrade to the generic wording instead of
 * throwing on the request path.
 */
function sharedPerson(share: PublicShare): { name: string; title: string } {
    const fallback = { name: '', title: '' }
    let parsed: unknown
    try {
        parsed = JSON.parse(share.data)
    } catch {
        return fallback
    }
    const personal = (parsed as { personal?: { name?: unknown; title?: unknown } } | null)?.personal
    return {
        name: typeof personal?.name === 'string' ? personal.name.trim() : '',
        title: typeof personal?.title === 'string' ? personal.title.trim() : ''
    }
}

/** Under a link preview's own truncation, so scrapers cut nothing mid-sentence. */
function clamp(value: string, limit: number): string {
    return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`
}

function shareTitle(share: PublicShare): string {
    return `${share.name || 'Resume'} · Papertrail`
}

function shareDescription(share: PublicShare): string {
    const { name, title } = sharedPerson(share)
    const who = [name, title].filter(Boolean).join(' · ')
    const line = who
        ? `${who} — resume shared from Papertrail.`
        : 'A resume shared from Papertrail.'
    return clamp(line, 180)
}

/**
 * The tags a pasted link is previewed with. `og:image` is a fixed card rather than a render of
 * this resume: the page itself is `noindex` and unguessable, and a per-share image would put a
 * fetchable picture of someone's CV behind the same token.
 */
export function shareMetaTags(share: PublicShare, pageUrl: URL): string[] {
    const title = shareTitle(share)
    const description = shareDescription(share)
    const image = new URL('/og.png', pageUrl).toString()
    const tags: [string, string, ('name' | 'property')?][] = [
        ['description', description, 'name'],
        ['og:title', title],
        ['og:description', description],
        ['og:locale', 'en_US'],
        ['og:type', 'profile'],
        ['og:site_name', 'Papertrail'],
        ['og:url', new URL(pageUrl.pathname, pageUrl).toString()],
        ['og:image', image],
        ['og:image:secure_url', image],
        ['og:image:type', 'image/png'],
        ['og:image:width', '1200'],
        ['og:image:height', '630'],
        ['og:image:alt', 'A resume typeset by Papertrail'],
        ['twitter:card', 'summary_large_image', 'name'],
        ['twitter:title', title, 'name'],
        ['twitter:description', description, 'name'],
        ['twitter:image', image, 'name'],
        ['twitter:image:alt', 'A resume typeset by Papertrail', 'name']
    ]
    return tags.map(
        ([key, value, attribute = 'property']) =>
            `<meta ${attribute}="${key}" content="${escapeAttribute(value)}">`
    )
}

/** Gives a pasted link a real title and preview instead of the builder's own metadata. */
function shareDocument(response: Response, share: PublicShare, pageUrl: URL): Response {
    const title = shareTitle(share)
    return new HTMLRewriter()
        .on('title', {
            element(element) {
                element.setInnerContent(title)
            }
        })
        .on('head', {
            element(element) {
                shareMetaTags(share, pageUrl).forEach(tag => element.append(tag, { html: true }))
            }
        })
        .transform(response)
}

function escapeAttribute(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

async function handleSharePage(
    request: Request,
    env: Env,
    token: string | undefined
): Promise<Response> {
    const url = new URL(request.url)
    // Extensionless: the assets binding redirects /share.html to /share rather than serving it.
    const page = await env.ASSETS.fetch(
        withoutValidators(new Request(new URL('/share', url), request))
    )
    const headers = new Headers(page.headers)
    headers.set('cache-control', 'private, no-store')
    headers.set('x-robots-tag', 'noindex, nofollow')
    const rebuilt = new Response(page.body, {
        status: page.status,
        statusText: page.statusText,
        headers
    })

    const share = token ? await publicShare(token, env) : null
    const document = share ? shareDocument(rebuilt, share, url) : rebuilt
    return isHtmlPage(request, page) ? localizeHtml(document, pickLocale(request)) : document
}

function redirectHosts(env: Env): string[] {
    return (env.REDIRECT_HOST ?? '')
        .split(',')
        .map(host => host.trim())
        .filter(Boolean)
}

function canonicalRedirect(url: URL, env: Env): Response | null {
    const secure = env.APP_ORIGIN.startsWith('https:')
    if (redirectHosts(env).includes(url.host)) {
        const target = new URL(url.pathname + url.search, env.APP_ORIGIN)
        return Response.redirect(target.toString(), 301)
    }
    if (secure && url.protocol === 'http:') {
        const target = new URL(url)
        target.protocol = 'https:'
        return Response.redirect(target.toString(), 301)
    }
    return null
}

/** Pins browsers to HTTPS once the canonical origin is on it; local and test origins stay plain. */
function withTransportSecurity(response: Response, env: Env): Response {
    if (!env.APP_ORIGIN.startsWith('https:')) return response
    const secured = new Response(response.body, response)
    secured.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains')
    return secured
}

async function handlePage(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const route = pageRoute(url.pathname)
    if (route?.locale === 'nl') {
        const english = new Request(new URL(route.page, url), request)
        const page = await env.ASSETS.fetch(withoutValidators(english))
        return isHtmlPage(request, page) ? localizeHtml(page, 'nl', route, url.origin) : page
    }
    const navigation = (request.headers.get('accept') ?? '').includes('text/html')
    const response = await env.ASSETS.fetch(navigation ? withoutValidators(request) : request)
    return isHtmlPage(request, response)
        ? localizeHtml(response, pickLocale(request), route, url.origin)
        : response
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const canonical = canonicalRedirect(url, env)
    if (canonical) return canonical
    if (url.pathname.startsWith('/api/')) return handleApi(request, env, ctx)
    if (url.pathname === '/_ra') {
        return createProxy({ secret: env.RA_SECRET, endpoint: ANALYTICS_API })(request)
    }
    const sharePath = /^\/s\/([^/]*)\/?$/.exec(url.pathname)
    if (sharePath) return handleSharePage(request, env, sharePath[1])
    return localeRedirect(request, url) ?? handlePage(request, env)
}

export default {
    async fetch(request, env, ctx): Promise<Response> {
        return withTransportSecurity(await route(request, env, ctx), env)
    }
} satisfies ExportedHandler<Env>
