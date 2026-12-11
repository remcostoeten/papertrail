import { type Env, type Profile, type Provider } from './env'
import { cookie, parseCookies } from './http'

type Account = {
    email: string
    name: string
    picture?: string
}

type Session = Account & {
    id: string
}

type UserRow = {
    email: string
    id: string
    name: string
    picture: string | null
}

const sessionLifetime = 30 * 24 * 60 * 60 * 1000

export async function sessionFor(request: Request, env: Env): Promise<Session | null> {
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

export function account(session: Session): Account {
    return { email: session.email, name: session.name, picture: session.picture }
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

/** The one place a session is minted, so the magic link and the OAuth callback cannot drift apart. */
export async function startSession(userId: string, request: Request, env: Env): Promise<string> {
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
