import { configuredProviders, finishAuth, startAuth } from './auth'
import { finishEmailAuth, startEmailAuth } from './email-auth'
import { type Env } from './env'
import { cookie, isSameOrigin, json, parseCookies } from './http'
import { libraryFromPayload, readLibrary, saveLibrary } from './library'
import { isOAuthProvider } from './oauth'
import { account, sessionFor } from './session'
import {
    createShare,
    isReportedKind,
    listShares,
    overSharedLimit,
    publicShare,
    recordEvent,
    refreshShare,
    relabelShare,
    revokeShare,
    shareActivity
} from './shares'

export async function handleApi(
    request: Request,
    env: Env,
    ctx: ExecutionContext
): Promise<Response> {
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
