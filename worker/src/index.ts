type Env = {
  APP_ORIGIN: string
  ASSETS: Fetcher
  DB: D1Database
  GOOGLE_CLIENT_ID: string
  GOOGLE_CLIENT_SECRET: string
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

type GoogleTokenResponse = {
  id_token?: string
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
}

type Library = {
  currentId: string
  drafts: LibraryDraft[]
}

type UserRow = {
  email: string
  id: string
  name: string
  picture: string | null
}

type DraftRow = {
  data: string
  id: string
  name: string
  updated_at: number
}

const sessionLifetime = 30 * 24 * 60 * 60 * 1000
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
  options?: { maxAge?: number },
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

function googleTokens(value: unknown): GoogleTokenResponse | null {
  if (!value || typeof value !== 'object') return null
  const idToken = (value as { id_token?: unknown }).id_token
  return typeof idToken === 'string' ? { id_token: idToken } : null
}

async function verifyGoogleIdToken(idToken: string, env: Env): Promise<GoogleClaims | null> {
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
  if (claims.aud !== env.GOOGLE_CLIENT_ID || claims.exp * 1000 <= Date.now()) return null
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
    ['verify'],
  )
  const signed = textEncoder.encode(`${encodedHeader}.${encodedClaims}`)
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    Uint8Array.from(bytes(encodedSignature)),
    signed,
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
     WHERE sessions.id = ? AND sessions.expires_at > ?`,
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

function isLibrary(value: unknown): value is Library {
  if (!value || typeof value !== 'object') return false
  const library = value as Library
  if (typeof library.currentId !== 'string' || !Array.isArray(library.drafts)) return false
  return library.drafts.every(draft => {
    return (
      typeof draft.id === 'string' &&
      typeof draft.name === 'string' &&
      typeof draft.updated === 'number' &&
      Number.isFinite(draft.updated) &&
      draft.data !== null &&
      typeof draft.data === 'object'
    )
  })
}

function libraryFromPayload(value: unknown): Library | null {
  if (!value || typeof value !== 'object') return null
  const library = (value as { library?: unknown }).library
  return isLibrary(library) ? library : null
}

async function readLibrary(userId: string, env: Env): Promise<Library> {
  const [draftResult, state] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, updated_at, data FROM drafts WHERE user_id = ?').bind(userId),
    env.DB.prepare('SELECT current_draft_id FROM library_state WHERE user_id = ?').bind(userId),
  ])
  const rows = (draftResult?.results ?? []) as DraftRow[]
  const current = state?.results[0] as { current_draft_id?: string } | undefined
  return {
    currentId: current?.current_draft_id ?? '',
    drafts: rows.map(row => ({
      id: row.id,
      name: row.name,
      updated: row.updated_at,
      data: JSON.parse(row.data) as unknown,
    })),
  }
}

async function saveLibrary(userId: string, library: Library, env: Env): Promise<void> {
  const existing = await env.DB.prepare('SELECT id FROM drafts WHERE user_id = ?')
    .bind(userId)
    .all<{ id: string }>()
  const incoming = new Set(library.drafts.map(draft => draft.id))
  const statements: D1PreparedStatement[] = library.drafts.map(draft => {
    return env.DB.prepare(
      `INSERT INTO drafts (user_id, id, name, updated_at, data)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, id) DO UPDATE SET
           name = excluded.name,
           updated_at = excluded.updated_at,
           data = excluded.data`,
    ).bind(userId, draft.id, draft.name, draft.updated, JSON.stringify(draft.data))
  })
  statements.push(
    env.DB.prepare(
      `INSERT INTO library_state (user_id, current_draft_id) VALUES (?, ?)
         ON CONFLICT(user_id) DO UPDATE SET current_draft_id = excluded.current_draft_id`,
    ).bind(userId, library.currentId),
  )
  existing.results.forEach(row => {
    if (!incoming.has(row.id)) {
      statements.push(
        env.DB.prepare('DELETE FROM drafts WHERE user_id = ? AND id = ?').bind(userId, row.id),
      )
    }
  })
  await env.DB.batch(statements)
}

function startGoogleAuth(request: Request, env: Env): Response {
  const state = crypto.randomUUID()
  const callback = appUrl(env, '/api/auth/callback').toString()
  const authorize = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authorize.searchParams.set('client_id', env.GOOGLE_CLIENT_ID)
  authorize.searchParams.set('redirect_uri', callback)
  authorize.searchParams.set('response_type', 'code')
  authorize.searchParams.set('scope', 'openid email profile')
  authorize.searchParams.set('state', state)
  authorize.searchParams.set('prompt', 'select_account')
  return redirect(authorize.toString(), {
    'set-cookie': cookie('papertrail_oauth_state', state, request, { maxAge: 600 }),
  })
}

async function finishGoogleAuth(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const expectedState = parseCookies(request).get('papertrail_oauth_state')
  const clearState = cookie('papertrail_oauth_state', '', request, { maxAge: 0 })

  if (!code || !state || !expectedState || state !== expectedState) {
    return redirect(appUrl(env, '/').toString(), { 'set-cookie': clearState })
  }

  const callback = appUrl(env, '/api/auth/callback').toString()
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: callback,
    }),
  })
  if (!tokenResponse.ok) return redirect(appUrl(env, '/').toString(), { 'set-cookie': clearState })

  const tokens = googleTokens(await tokenResponse.json())
  if (!tokens?.id_token) return redirect(appUrl(env, '/').toString(), { 'set-cookie': clearState })
  const claims = await verifyGoogleIdToken(tokens.id_token, env)
  if (!claims) return redirect(appUrl(env, '/').toString(), { 'set-cookie': clearState })

  const now = Date.now()
  const userId = crypto.randomUUID()
  const user = await env.DB.prepare('SELECT id FROM users WHERE google_subject = ?')
    .bind(claims.sub)
    .first<{ id: string }>()
  const id = user?.id ?? userId
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO users (id, google_subject, email, name, picture, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(google_subject) DO UPDATE SET
           email = excluded.email,
           name = excluded.name,
           picture = excluded.picture,
           updated_at = excluded.updated_at`,
    ).bind(
      id,
      claims.sub,
      claims.email,
      claims.name ?? claims.email,
      claims.picture ?? null,
      now,
      now,
    ),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
  ])
  const sessionId = crypto.randomUUID()
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(sessionId, id, now + sessionLifetime)
    .run()

  return redirectWithCookies(appUrl(env, '/').toString(), [
    clearState,
    cookie('papertrail_session', sessionId, request, { maxAge: sessionLifetime / 1000 }),
  ])
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  if (url.pathname === '/api/auth/google' && request.method === 'GET')
    return startGoogleAuth(request, env)
  if (url.pathname === '/api/auth/callback' && request.method === 'GET')
    return finishGoogleAuth(request, env)
  if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
    if (!isSameOrigin(request, env)) return new Response(null, { status: 403 })
    const id = parseCookies(request).get('papertrail_session')
    if (id) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
    return new Response(null, {
      status: 204,
      headers: { 'set-cookie': cookie('papertrail_session', '', request, { maxAge: 0 }) },
    })
  }

  const session = await sessionFor(request, env)
  if (!session) return json({ error: 'Unauthorized' }, { status: 401 })
  if (url.pathname === '/api/auth/me' && request.method === 'GET')
    return json({ account: account(session) })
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
  return json({ error: 'Not found' }, { status: 404 })
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) return handleApi(request, env)
    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
