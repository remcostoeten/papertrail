import { describe, expect, it } from 'vitest'
import { isHtmlPage, localizeHtml, pickLocale, withoutValidators } from '../src/locale'

const PAGE = `<!doctype html><html lang="en"><head>
<title data-i18n="common.openApp">Open app</title>
</head><body>
<a data-i18n="common.openApp">Open app</a>
<p data-i18n-html="common.privacy">Privacy</p>
<nav data-i18n-attr="aria-label:common.footerNav; data-tip:common.home" aria-label="Footer"></nav>
<span data-i18n="nope.missing">kept</span>
<div data-locale="en">English prose</div>
<div data-locale="nl" hidden>Nederlandse tekst</div>
</body></html>`

function page(): Response {
    return new Response(PAGE, {
        headers: { 'content-type': 'text/html; charset=utf-8', etag: '"abc"' }
    })
}

function request(headers: Record<string, string>): Request {
    return new Request('https://papertrail.test/', { headers })
}

describe('pickLocale', () => {
    it('prefers the cookie over Accept-Language', () => {
        expect(
            pickLocale(request({ cookie: 'a=1; papertrail_locale=en', 'accept-language': 'nl' }))
        ).toBe('en')
        expect(
            pickLocale(request({ cookie: 'papertrail_locale=nl', 'accept-language': 'en' }))
        ).toBe('nl')
    })

    it('ignores a cookie that is not a locale', () => {
        expect(
            pickLocale(request({ cookie: 'papertrail_locale=fr', 'accept-language': 'nl-NL' }))
        ).toBe('nl')
    })

    it('ranks Accept-Language by q and order, skipping other languages', () => {
        expect(pickLocale(request({ 'accept-language': 'de-DE,nl-BE;q=0.8,en;q=0.7' }))).toBe('nl')
        expect(pickLocale(request({ 'accept-language': 'nl;q=0.5, en-GB;q=0.9' }))).toBe('en')
        expect(pickLocale(request({ 'accept-language': 'nl;q=0, en;q=0.1' }))).toBe('en')
        expect(pickLocale(request({ 'accept-language': 'fr-FR' }))).toBe('en')
        expect(pickLocale(request({}))).toBe('en')
    })
})

describe('localizeHtml', () => {
    it('renders the Dutch page before it reaches the browser', async () => {
        const response = localizeHtml(page(), 'nl')
        const html = await response.text()

        expect(html).toContain('<html lang="nl" data-server-locale="nl">')
        expect(html).toContain('<title data-i18n="common.openApp">App openen</title>')
        expect(html).toContain('<a data-i18n="common.openApp">App openen</a>')
        expect(html).toContain('aria-label="Voettekst"')
        expect(html).toContain('data-tip="Home"')
        expect(html).toContain('<span data-i18n="nope.missing">kept</span>')
        expect(html).toMatch(/<div data-locale="en" hidden(="")?>English prose<\/div>/)
        expect(html).toContain('<div data-locale="nl">Nederlandse tekst</div>')
    })

    it('injects html messages as markup', async () => {
        const html = await localizeHtml(page(), 'nl').text()
        expect(html).toContain('<p data-i18n-html="common.privacy">Privacy</p>')
    })

    it('leaves English markup alone apart from marking the served locale', async () => {
        const html = await localizeHtml(page(), 'en').text()
        expect(html).toContain('<html lang="en" data-server-locale="en">')
        expect(html).toContain('<a data-i18n="common.openApp">Open app</a>')
        expect(html).toContain('<div data-locale="nl" hidden>Nederlandse tekst</div>')
    })

    it('drops the other language from a page that has a URL per locale', async () => {
        const english = await localizeHtml(page(), 'en', { locale: 'en', page: '/' }).text()
        expect(english).toContain('<div data-locale="en">English prose</div>')
        expect(english).not.toContain('Nederlandse tekst')

        const dutch = await localizeHtml(
            page(),
            'nl',
            { locale: 'nl', page: '/' },
            'https://papertrail.test'
        ).text()
        expect(dutch).toContain('<div data-locale="nl">Nederlandse tekst</div>')
        expect(dutch).not.toContain('English prose')
    })

    it('varies on the inputs and drops the English validators', () => {
        const response = localizeHtml(page(), 'nl')
        expect(response.headers.get('vary')).toContain('Accept-Language')
        expect(response.headers.get('vary')).toContain('Cookie')
        expect(response.headers.get('etag')).toBeNull()
        expect(response.headers.get('content-language')).toBe('nl')
    })
})

describe('request plumbing', () => {
    it('only treats successful html GETs as pages', () => {
        const get = new Request('https://papertrail.test/')
        const post = new Request('https://papertrail.test/', { method: 'POST' })
        const css = new Response('', { headers: { 'content-type': 'text/css' } })
        const notModified = new Response(null, { status: 304 })

        expect(isHtmlPage(get, page())).toBe(true)
        expect(isHtmlPage(post, page())).toBe(false)
        expect(isHtmlPage(get, css)).toBe(false)
        expect(isHtmlPage(get, notModified)).toBe(false)
    })

    it('strips conditional headers so the assets binding sends a body', () => {
        const stripped = withoutValidators(
            request({ 'if-none-match': '"abc"', 'if-modified-since': 'x', accept: 'text/html' })
        )
        expect(stripped.headers.get('if-none-match')).toBeNull()
        expect(stripped.headers.get('if-modified-since')).toBeNull()
        expect(stripped.headers.get('accept')).toBe('text/html')
    })
})
