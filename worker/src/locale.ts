import { isMessageKey, MESSAGES } from '../../src/i18n/messages'

export type Locale = 'en' | 'nl'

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

function message(locale: Locale, key: string): string | null {
    return isMessageKey(key) ? MESSAGES[locale][key] : null
}

/**
 * The server half of `translateDom`: the same `data-i18n*` and `data-locale` hooks, applied
 * while streaming, so a Dutch reader never sees the English markup the build ships.
 * `data-server-locale` tells the client which language it was handed.
 */
export function localizeHtml(response: Response, locale: Locale): Response {
    const headers = new Headers(response.headers)
    headers.append('vary', 'Cookie, Accept-Language')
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
    if (locale === 'en') return rewriter.transform(rebuilt)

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

/** Only full page loads are rewritten; assets, redirects and 304s pass through untouched. */
export function isHtmlPage(request: Request, response: Response): boolean {
    return (
        (request.method === 'GET' || request.method === 'HEAD') &&
        response.status === 200 &&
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
