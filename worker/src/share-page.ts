import { type Env } from './env'
import { isHtmlPage, localizeHtml, pickLocale, withoutValidators } from './locale'
import { type PublicShare, publicShare } from './shares'

/**
 * The person behind the snapshot, when the stored draft still looks like one. A share is a
 * frozen copy of whatever schema was current when it was minted, so nothing here may assume
 * a shape: a card built from a stale draft has to degrade to the generic wording instead of
 * throwing on the request path.
 */
function sharedPerson(share: PublicShare): { name: string; title: string } {
    const fallback = { name: '', title: '' }
    let parsed: unknown
    try {
        parsed = JSON.parse(share.data)
    } catch {
        return fallback
    }
    const personal = (parsed as { personal?: { name?: unknown; title?: unknown } } | null)?.personal
    return {
        name: typeof personal?.name === 'string' ? personal.name.trim() : '',
        title: typeof personal?.title === 'string' ? personal.title.trim() : ''
    }
}

/** Under a link preview's own truncation, so scrapers cut nothing mid-sentence. */
function clamp(value: string, limit: number): string {
    return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`
}

function shareTitle(share: PublicShare): string {
    return `${share.name || 'Resume'} · Papertrail`
}

function shareDescription(share: PublicShare): string {
    const { name, title } = sharedPerson(share)
    const who = [name, title].filter(Boolean).join(' · ')
    const line = who
        ? `${who} — resume shared from Papertrail.`
        : 'A resume shared from Papertrail.'
    return clamp(line, 180)
}

/**
 * The tags a pasted link is previewed with. `og:image` is a fixed card rather than a render of
 * this resume: the page itself is `noindex` and unguessable, and a per-share image would put a
 * fetchable picture of someone's CV behind the same token.
 */
export function shareMetaTags(share: PublicShare, pageUrl: URL): string[] {
    const title = shareTitle(share)
    const description = shareDescription(share)
    const image = new URL('/og.png', pageUrl).toString()
    const tags: [string, string, ('name' | 'property')?][] = [
        ['description', description, 'name'],
        ['og:title', title],
        ['og:description', description],
        ['og:locale', 'en_US'],
        ['og:type', 'profile'],
        ['og:site_name', 'Papertrail'],
        ['og:url', new URL(pageUrl.pathname, pageUrl).toString()],
        ['og:image', image],
        ['og:image:secure_url', image],
        ['og:image:type', 'image/png'],
        ['og:image:width', '1200'],
        ['og:image:height', '630'],
        ['og:image:alt', 'A resume typeset by Papertrail'],
        ['twitter:card', 'summary_large_image', 'name'],
        ['twitter:title', title, 'name'],
        ['twitter:description', description, 'name'],
        ['twitter:image', image, 'name'],
        ['twitter:image:alt', 'A resume typeset by Papertrail', 'name']
    ]
    return tags.map(
        ([key, value, attribute = 'property']) =>
            `<meta ${attribute}="${key}" content="${escapeAttribute(value)}">`
    )
}

/** Gives a pasted link a real title and preview instead of the builder's own metadata. */
function shareDocument(response: Response, share: PublicShare, pageUrl: URL): Response {
    const title = shareTitle(share)
    return new HTMLRewriter()
        .on('title', {
            element(element) {
                element.setInnerContent(title)
            }
        })
        .on('head', {
            element(element) {
                shareMetaTags(share, pageUrl).forEach(tag => element.append(tag, { html: true }))
            }
        })
        .transform(response)
}

function escapeAttribute(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

export async function handleSharePage(
    request: Request,
    env: Env,
    token: string | undefined
): Promise<Response> {
    const url = new URL(request.url)
    // Extensionless: the assets binding redirects /share.html to /share rather than serving it.
    const page = await env.ASSETS.fetch(
        withoutValidators(new Request(new URL('/share', url), request))
    )
    const headers = new Headers(page.headers)
    headers.set('cache-control', 'private, no-store')
    headers.set('x-robots-tag', 'noindex, nofollow')
    const rebuilt = new Response(page.body, {
        status: page.status,
        statusText: page.statusText,
        headers
    })

    const share = token ? await publicShare(token, env) : null
    const document = share ? shareDocument(rebuilt, share, url) : rebuilt
    return isHtmlPage(request, page) ? localizeHtml(document, pickLocale(request)) : document
}
