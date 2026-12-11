import { type Env, type OAuthProvider, type Profile, type Provider } from './env'
import { appUrl, textEncoder } from './http'

type OAuthClient = {
    id: string
    secret: string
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

export const oauthProviders: OAuthProvider[] = ['google', 'github']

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

export function isOAuthProvider(value: string): value is OAuthProvider {
    return (oauthProviders as string[]).includes(value)
}

export function clientFor(provider: OAuthProvider, env: Env): OAuthClient | null {
    const id = provider === 'google' ? env.GOOGLE_CLIENT_ID : env.GITHUB_CLIENT_ID
    const secret = provider === 'google' ? env.GOOGLE_CLIENT_SECRET : env.GITHUB_CLIENT_SECRET
    return id && secret ? { id, secret } : null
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

export function authorizeUrl(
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

export function profileFor(
    provider: Provider,
    code: string,
    client: OAuthClient,
    env: Env
): Promise<Profile | null> {
    return provider === 'google'
        ? googleProfile(code, client, env)
        : githubProfile(code, client, env)
}
