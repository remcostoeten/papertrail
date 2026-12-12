import { createProxy } from '@spoar/sdk/proxy'
import { handleApi } from './api'
import { type Env } from './env'
import {
    isHtmlPage,
    localeRedirect,
    type Locale,
    localizeHtml,
    pageRoute,
    type PageRoute,
    pickLocale,
    slashRedirect,
    withoutValidators
} from './locale'
import { handleSharePage } from './share-page'

export type { Env, OAuthProvider, Profile, Provider } from './env'
export { linkIdentity } from './session'
export { shareMetaTags } from './share-page'

const ANALYTICS_API = 'https://api.analytics.remcostoeten.nl'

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

/** An English URL is English for everyone who stays on it; a missing page under `/nl` is Dutch. */
function pageLocale(request: Request, url: URL, route: PageRoute | null): Locale {
    if (route) return route.locale
    return url.pathname.startsWith('/nl/') ? 'nl' : pickLocale(request)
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
        ? localizeHtml(response, pageLocale(request, url, route), route, url.origin)
        : response
}

/** Browsers must revalidate the script on every check, or a deploy would not replace the cache. */
async function handleServiceWorker(request: Request, env: Env): Promise<Response> {
    const script = await env.ASSETS.fetch(request)
    const headers = new Headers(script.headers)
    headers.set('cache-control', 'no-cache')
    if (script.ok) headers.set('content-type', 'text/javascript; charset=utf-8')
    return new Response(script.body, {
        status: script.status,
        statusText: script.statusText,
        headers
    })
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const canonical = canonicalRedirect(url, env)
    if (canonical) return canonical
    if (url.pathname.startsWith('/api/')) return handleApi(request, env, ctx)
    if (url.pathname === '/sw.js') return handleServiceWorker(request, env)
    if (url.pathname === '/_ra') {
        return createProxy({ secret: env.RA_SECRET, endpoint: ANALYTICS_API })(request)
    }
    const sharePath = /^\/s\/([^/]*)\/?$/.exec(url.pathname)
    if (sharePath) return handleSharePage(request, env, sharePath[1])
    return localeRedirect(request, url) ?? slashRedirect(url) ?? handlePage(request, env)
}

export default {
    async fetch(request, env, ctx): Promise<Response> {
        return withTransportSecurity(await route(request, env, ctx), env)
    }
} satisfies ExportedHandler<Env>
