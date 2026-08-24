import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { linkIdentity, type Profile, type Provider } from '../src/index'
import { call } from './helpers'

function profile(subject: string, email: string, name = 'Person'): Profile {
    return { subject, email, name }
}

async function link(provider: Provider, next: Profile): Promise<string> {
    const id = await linkIdentity(provider, next, env)
    expect(id).toBeTruthy()
    return id as string
}

async function emailOf(userId: string): Promise<string | undefined> {
    const row = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
        .bind(userId)
        .first<{ email: string }>()
    return row?.email
}

function stateCookie(response: Response): string {
    const header = response.headers.get('set-cookie') ?? ''
    return /papertrail_oauth_state=([^;]*)/.exec(header)?.[1] ?? ''
}

describe('GET /api/auth/providers', () => {
    it('offers every provider that has credentials configured', async () => {
        const response = await call('/api/auth/providers')
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ providers: ['google', 'github', 'email'] })
    })
})

describe('starting a sign-in', () => {
    it('sends the visitor to the provider with the nonce it will check on the way back', async () => {
        const response = await call('/api/auth/github', { redirect: 'manual' })
        expect(response.status).toBe(302)

        const target = new URL(response.headers.get('location') ?? '')
        expect(target.origin).toBe('https://github.com')
        expect(target.searchParams.get('client_id')).toBe('github-test-id')
        expect(target.searchParams.get('redirect_uri')).toBe(
            `${env.APP_ORIGIN}/api/auth/callback/github`
        )
        expect(stateCookie(response)).toBe(`github%3A${target.searchParams.get('state')}`)
    })

    it('keeps Google on its already registered callback', async () => {
        const response = await call('/api/auth/google', { redirect: 'manual' })
        const target = new URL(response.headers.get('location') ?? '')
        expect(target.origin).toBe('https://accounts.google.com')
        expect(target.searchParams.get('redirect_uri')).toBe(`${env.APP_ORIGIN}/api/auth/callback`)
        expect(stateCookie(response)).toContain('google')
    })

    it('starts nothing for a provider it does not know', async () => {
        const response = await call('/api/auth/facebook', { redirect: 'manual' })
        expect(response.status).toBe(401)
        expect(response.headers.get('set-cookie')).toBeNull()
    })
})

describe('finishing a sign-in', () => {
    it('drops a callback whose state does not match the cookie', async () => {
        const response = await call('/api/auth/callback/github?code=abc&state=forged', {
            redirect: 'manual',
            headers: { cookie: 'papertrail_oauth_state=github%3Areal-nonce' }
        })
        expect(response.status).toBe(302)
        expect(response.headers.get('location')).toBe(`${env.APP_ORIGIN}/app`)
        expect(response.headers.get('set-cookie')).not.toContain('papertrail_session=')
    })

    it('drops a callback with no state cookie at all', async () => {
        const response = await call('/api/auth/callback?code=abc&state=loose', {
            redirect: 'manual'
        })
        expect(response.status).toBe(302)
        expect(response.headers.get('set-cookie')).not.toContain('papertrail_session=')
    })
})

describe('linkIdentity', () => {
    it('creates an account the first time a provider brings someone in', async () => {
        const id = await link('google', profile('g-1', 'First@Example.com'))
        expect(await emailOf(id)).toBe('first@example.com')
    })

    it('returns the same account when the same identity signs in again', async () => {
        const first = await link('google', profile('g-2', 'again@example.com', 'Old Name'))
        const second = await link('google', profile('g-2', 'again@example.com', 'New Name'))
        expect(second).toBe(first)

        const row = await env.DB.prepare('SELECT name FROM users WHERE id = ?')
            .bind(first)
            .first<{ name: string }>()
        expect(row?.name).toBe('New Name')
    })

    it('links a second provider onto the account that already owns the verified email', async () => {
        const google = await link('google', profile('g-3', 'shared@example.com'))
        const github = await link('github', profile('gh-3', 'SHARED@example.com'))
        expect(github).toBe(google)

        const identities = await env.DB.prepare(
            'SELECT provider FROM identities WHERE user_id = ? ORDER BY provider'
        )
            .bind(google)
            .all<{ provider: string }>()
        expect(identities.results.map(row => row.provider)).toEqual(['github', 'google'])
    })

    it('keeps separate accounts for separate emails', async () => {
        const one = await link('google', profile('g-4', 'one@example.com'))
        const two = await link('github', profile('gh-4', 'two@example.com'))
        expect(two).not.toBe(one)
    })

    /** Otherwise anyone could move their GitHub email to someone else's address and take the account. */
    it('never re-points a known identity at the account owning its new email', async () => {
        const victim = await link('google', profile('g-5', 'victim@example.com'))
        const attacker = await link('github', profile('gh-5', 'attacker@example.com'))

        const after = await link('github', profile('gh-5', 'victim@example.com'))
        expect(after).toBe(attacker)
        expect(after).not.toBe(victim)
        expect(await emailOf(attacker)).toBe('attacker@example.com')
    })
})
