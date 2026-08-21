import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import worker from '../src/index'

type Json = Record<string, unknown>

/** A plain `new Request()` lacks the `cf` properties the Worker's own handler signature expects. */
type IncomingRequest = Parameters<typeof worker.fetch>[0]

export const origin = env.APP_ORIGIN

/** Runs one request through the Worker and waits for its waitUntil work, so view counts land. */
export async function call(path: string, init?: RequestInit): Promise<Response> {
  const ctx = createExecutionContext()
  const request = new Request(new URL(path, origin), init) as IncomingRequest
  const response = await worker.fetch(request, env, ctx)
  await waitOnExecutionContext(ctx)
  return response
}

let users = 0

/** Inserts a user, an identity and a live session straight into D1; the OAuth dance is not under test. */
export async function signIn(): Promise<{ cookie: string; userId: string }> {
  users += 1
  const userId = `user-${users}`
  const sessionId = `session-${users}`
  const now = Date.now()
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO users (id, email, name, picture, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?)`,
    ).bind(userId, `${userId}@example.com`, `User ${users}`, now, now),
    env.DB.prepare(
      'INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)',
    ).bind('google', `sub-${users}`, userId, now),
    env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(
      sessionId,
      userId,
      now + 60 * 60 * 1000,
    ),
  ])
  return { cookie: `papertrail_session=${sessionId}`, userId }
}

export function authed(cookie: string, init?: RequestInit & { json?: unknown }): RequestInit {
  const headers = new Headers(init?.headers)
  headers.set('cookie', cookie)
  headers.set('origin', origin)
  const { json: body, ...rest } = init ?? {}
  if (body !== undefined) {
    headers.set('content-type', 'application/json')
    return { ...rest, headers, body: JSON.stringify(body) }
  }
  return { ...rest, headers }
}

export function draft(id: string, updated: number, extra?: Json): Json {
  return { id, name: `Draft ${id}`, updated, data: { title: id, ...extra } }
}

export async function putLibrary(cookie: string, library: Json): Promise<Response> {
  return call('/api/library', authed(cookie, { method: 'PUT', json: { library } }))
}

export async function readLibrary(cookie: string): Promise<{
  currentId: string
  drafts: {
    id: string
    name: string
    updated: number
    data: Json
    application?: {
      company: string
      role: string
      url: string
      stage: string
      appliedAt: string
      notes: string
    }
    revisions?: { id: string; at: number; label?: string; data: Json }[]
  }[]
  deleted: { id: string; at: number; draft?: Json }[]
}> {
  const response = await call('/api/library', authed(cookie))
  const body = await response.json<{ library: Awaited<ReturnType<typeof readLibrary>> }>()
  return body.library
}
