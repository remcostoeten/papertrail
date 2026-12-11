import { type Env, type OAuthProvider, type Provider } from './env'
import { mailer } from './email-auth'
import { appUrl, cookie, parseCookies, redirect, redirectWithCookies } from './http'
import { authorizeUrl, clientFor, isOAuthProvider, oauthProviders, profileFor } from './oauth'
import { linkIdentity, startSession } from './session'

/** A provider with no credentials configured is not offered, so the UI cannot lead into a dead end. */
export function configuredProviders(env: Env): Provider[] {
    const configured: Provider[] = oauthProviders.filter(
        provider => clientFor(provider, env) !== null
    )
    if (mailer(env)) configured.push('email')
    return configured
}

/** The cookie carries the provider as well as the nonce, so the callback knows who is answering. */
export function startAuth(provider: OAuthProvider, request: Request, env: Env): Response {
    const client = clientFor(provider, env)
    if (!client) return redirect(appUrl(env, '/app').toString())

    const nonce = crypto.randomUUID()
    return redirect(authorizeUrl(provider, client, nonce, env), {
        'set-cookie': cookie('papertrail_oauth_state', `${provider}:${nonce}`, request, {
            maxAge: 600
        })
    })
}

export async function finishAuth(request: Request, env: Env): Promise<Response> {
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
