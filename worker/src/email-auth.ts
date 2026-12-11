import { type Env } from './env'
import { appUrl, redirect, redirectWithCookies, textEncoder, tokenAlphabet } from './http'
import { linkIdentity, startSession } from './session'

const loginTokenLifetime = 15 * 60 * 1000
/** One live link per address at a time, so the form cannot be pointed at someone as a mail cannon. */
const loginTokenCooldown = 60 * 1000

/**
 * Every accepted send spends part of a finite monthly mail quota, so the budget is per client IP
 * rather than per address — otherwise one caller walking a word list drains it for everyone.
 */
async function overLoginLimit(request: Request, env: Env): Promise<boolean> {
    const client = request.headers.get('cf-connecting-ip') ?? 'unknown'
    const { success } = await env.SHARED_RATE_LIMIT.limit({ key: `login:${client}` })
    return !success
}

export function mailer(env: Env): { from: string; key: string } | null {
    return env.RESEND_API_KEY && env.EMAIL_FROM
        ? { from: env.EMAIL_FROM, key: env.RESEND_API_KEY }
        : null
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
export async function startEmailAuth(request: Request, env: Env): Promise<Response> {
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
export async function finishEmailAuth(request: Request, env: Env): Promise<Response> {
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
