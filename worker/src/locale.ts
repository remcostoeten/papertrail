import { isMessageKey, MESSAGES } from '../../src/i18n/messages'
import { structuredDataTag } from './structured-data'

export type Locale = 'en' | 'nl'

/** A page that exists in both languages: English at the root, Dutch under `/nl`. */
export type PageRoute = {
    locale: Locale
    page: string
}

const LOCALIZED_PAGES: ReadonlySet<string> = new Set([
    '',
    'features',
    'guide',
    'changelog',
    'privacy',
    'terms'
])

/** Written by the client's `setLocale`; read here so the first byte is already in that language. */
export const LOCALE_COOKIE = 'papertrail_locale'

function isLocale(value: unknown): value is Locale {
    return value === 'en' || value === 'nl'
}

function cookieLocale(header: string | null): Locale | null {
    for (const part of (header ?? '').split(';')) {
        const [name, value] = part.trim().split('=')
        if (name === LOCALE_COOKIE && isLocale(value)) return value
    }
    return null
}

function acceptedLocale(header: string | null): Locale {
    const ranked = (header ?? '')
        .split(',')
        .map((entry, index) => {
            const [tag = '', ...params] = entry.trim().split(';')
            const q = params.map(p => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean)
            return { tag: tag.toLowerCase(), q: q === undefined ? 1 : Number(q), index }
        })
        .filter(entry => entry.q > 0 && /^(en|nl)\b/.test(entry.tag))
        .sort((a, b) => b.q - a.q || a.index - b.index)
    return ranked[0]?.tag.startsWith('nl') ? 'nl' : 'en'
}

/** A stored choice wins; otherwise the highest-ranked English or Dutch `Accept-Language` entry. */
export function pickLocale(request: Request): Locale {
    return (
        cookieLocale(request.headers.get('cookie')) ??
        acceptedLocale(request.headers.get('accept-language'))
    )
}

/** `/nl/features` is the Dutch `/features`; `/features` is English; anything else is not a page. */
export function pageRoute(pathname: string): PageRoute | null {
    const dutch = pathname === '/nl' || pathname.startsWith('/nl/')
    const page = (dutch ? pathname.slice(3) : pathname).replace(/^\/|\/$/g, '')
    if (!LOCALIZED_PAGES.has(page)) return null
    return { locale: dutch ? 'nl' : 'en', page: page ? `/${page}` : '/' }
}

/** The URL a page lives at in a locale, the inverse of `pageRoute`. */
export function pagePath(route: PageRoute): string {
    if (route.locale === 'en') return route.page
    return route.page === '/' ? '/nl' : `/nl${route.page}`
}

/**
 * English pages send a Dutch reader to the Dutch URL: the cookie first, then `Accept-Language`.
 * Crawlers send neither and stay on English, where hreflang points them at `/nl`. A Dutch URL
 * is never redirected away from, so a shared link opens in the language it was shared in.
 */
export function localeRedirect(request: Request, url: URL): Response | null {
    const route = pageRoute(url.pathname)
    if (!route || route.locale === 'nl' || pickLocale(request) !== 'nl') return null
    const target = new URL(pagePath({ locale: 'nl', page: route.page }) + url.search, url)
    return new Response(null, {
        status: 302,
        headers: {
            location: target.toString(),
            vary: 'Cookie, Accept-Language',
            'cache-control': 'private, no-store'
        }
    })
}

/** `/nl/` and `/guide/` answer at the slashless URL only, so each page is indexed once. */
export function slashRedirect(url: URL): Response | null {
    const route = pageRoute(url.pathname)
    if (!route || url.pathname === pagePath(route)) return null
    return Response.redirect(new URL(pagePath(route) + url.search, url).toString(), 301)
}

function message(locale: Locale, key: string): string | null {
    return isMessageKey(key) ? MESSAGES[locale][key] : null
}

/**
 * The server half of `translateDom`: the same `data-i18n*` and `data-locale` hooks, applied
 * while streaming, so a Dutch reader never sees the English markup the build ships.
 * `data-server-locale` tells the client which language it was handed.
 */
export function localizeHtml(
    response: Response,
    locale: Locale,
    route: PageRoute | null = null,
    origin = ''
): Response {
    const headers = new Headers(response.headers)
    /* A Dutch URL reads the same for everyone; every other page depends on the reader. */
    if (route?.locale !== 'nl') headers.append('vary', 'Cookie, Accept-Language')
    /* The assets binding's ETag names the English file; a 304 against it could hand a
       browser the other language's cached copy. */
    headers.delete('etag')
    headers.delete('last-modified')
    headers.set('content-language', locale)
    const rebuilt = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    })

    const rewriter = new HTMLRewriter().on('html', {
        element(element) {
            element.setAttribute('lang', locale)
            element.setAttribute('data-server-locale', locale)
        }
    })
    /* A routed page switches language by navigating, so the other locale's prose is dead
       weight that crawlers would index as hidden duplicate content. */
    if (route?.locale === locale)
        rewriter.on('[data-locale]', {
            element(element) {
                if (element.getAttribute('data-locale') !== locale) element.remove()
            }
        })
    if (route && origin)
        rewriter.on('head', {
            element(element) {
                element.append(structuredDataTag(route, origin), { html: true })
            }
        })
    if (locale === 'en') return rewriter.transform(rebuilt)

    if (route) {
        const dutchUrl = new URL(pagePath(route), origin).toString()
        rewriter
            .on('link[rel="canonical"]', {
                element(element) {
                    element.setAttribute('href', dutchUrl)
                }
            })
            .on('meta[property="og:url"]', {
                element(element) {
                    element.setAttribute('content', dutchUrl)
                }
            })
            .on('meta[property="og:locale:alternate"]', {
                element(element) {
                    element.setAttribute('content', 'en_US')
                }
            })
            .on('a[href]', {
                element(element) {
                    const href = element.getAttribute('href') ?? ''
                    const linked = href.startsWith('/')
                        ? pageRoute(href.split(/[?#]/)[0] ?? '')
                        : null
                    if (linked?.locale === 'en')
                        element.setAttribute(
                            'href',
                            pagePath({ locale: 'nl', page: linked.page }) +
                                href.slice(linked.page.length)
                        )
                }
            })
    }

    return rewriter
        .on('[data-i18n]', {
            element(element) {
                const text = message(locale, element.getAttribute('data-i18n') ?? '')
                if (text !== null) element.setInnerContent(text)
            }
        })
        .on('[data-i18n-html]', {
            element(element) {
                const html = message(locale, element.getAttribute('data-i18n-html') ?? '')
                if (html !== null) element.setInnerContent(html, { html: true })
            }
        })
        .on('[data-i18n-attr]', {
            element(element) {
                for (const pair of (element.getAttribute('data-i18n-attr') ?? '').split(';')) {
                    const [attr, key] = pair.split(':').map(part => part.trim())
                    if (!attr || !key) continue
                    const value = message(locale, key)
                    if (value !== null) element.setAttribute(attr, value)
                }
            }
        })
        .on('[data-locale]', {
            element(element) {
                if (element.getAttribute('data-locale') === locale)
                    element.removeAttribute('hidden')
                else element.setAttribute('hidden', '')
            }
        })
        .transform(rebuilt)
}

/** Only full page loads and the 404 page are rewritten; assets, redirects and 304s pass through. */
export function isHtmlPage(request: Request, response: Response): boolean {
    return (
        (request.method === 'GET' || request.method === 'HEAD') &&
        (response.status === 200 || response.status === 404) &&
        (response.headers.get('content-type') ?? '').includes('text/html')
    )
}

/** Drops validators so the assets binding sends a body to rewrite instead of a 304. */
export function withoutValidators(request: Request): Request {
    const headers = new Headers(request.headers)
    headers.delete('if-none-match')
    headers.delete('if-modified-since')
    return new Request(request, { headers })
}
