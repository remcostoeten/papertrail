import { type MessageKey, MESSAGES } from '../../src/i18n/messages'
import { pagePath, type PageRoute } from './locale'

type PageMeta = {
    title: MessageKey
    description: MessageKey
    crumb?: MessageKey
}

const PAGES: Record<string, PageMeta> = {
    '/': { title: 'landing.title', description: 'landing.description' },
    '/features': {
        title: 'legal.features.title',
        description: 'legal.features.description',
        crumb: 'common.features'
    },
    '/guide': {
        title: 'legal.guide.title',
        description: 'legal.guide.description',
        crumb: 'common.guide'
    },
    '/changelog': {
        title: 'legal.changelog.title',
        description: 'legal.changelog.description',
        crumb: 'common.changelog'
    },
    '/privacy': {
        title: 'legal.privacy.title',
        description: 'legal.privacy.description',
        crumb: 'common.privacy'
    },
    '/terms': {
        title: 'legal.terms.title',
        description: 'legal.terms.description',
        crumb: 'common.terms'
    }
}

const GUIDE_PUBLISHED = '2026-10-15'

/**
 * @name structuredData
 * @description Builds the JSON-LD graph of a public page in the language it is served in, so the
 * Dutch URLs describe themselves instead of repeating the English page's data.
 * @example structuredData({ locale: 'nl', page: '/guide' }, 'https://papertrail.cv')
 */
export function structuredData(route: PageRoute, origin: string): object | null {
    const meta = PAGES[route.page]
    if (!meta) return null

    const text = MESSAGES[route.locale]
    const home = new URL(pagePath({ locale: route.locale, page: '/' }), origin).toString()
    const url = new URL(pagePath(route), origin).toString()
    const website = `${origin}/#website`
    const software = `${origin}/#software`
    const organization = `${origin}/#organization`
    const image = text['landing.ogImage']
    const author = {
        '@type': 'Person',
        name: 'Remco Stoeten',
        url: 'https://www.remcostoeten.nl'
    }

    const graph: object[] = [
        {
            '@type': 'WebSite',
            '@id': website,
            url: `${origin}/`,
            name: 'Papertrail',
            inLanguage: ['en', 'nl'],
            publisher: { '@id': organization }
        },
        {
            '@type': 'Organization',
            '@id': organization,
            name: 'Papertrail',
            url: `${origin}/`,
            logo: `${origin}/icon-512.png`,
            founder: author
        },
        {
            '@type': 'WebPage',
            '@id': `${url}#webpage`,
            url,
            name: text[meta.title],
            description: text[meta.description],
            inLanguage: route.locale,
            isPartOf: { '@id': website },
            about: { '@id': software },
            primaryImageOfPage: image
        }
    ]

    if (route.page === '/' || route.page === '/features')
        graph.push({
            '@type': 'WebApplication',
            '@id': software,
            name: 'Papertrail',
            url: `${origin}/app`,
            description: text['landing.description'],
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web',
            browserRequirements: 'Requires JavaScript',
            inLanguage: ['en', 'nl'],
            isAccessibleForFree: true,
            image,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }
        })

    if (route.page === '/guide')
        graph.push({
            '@type': 'Article',
            headline: text['legal.guide.title'].replace(/ \| Papertrail$/, ''),
            description: text['legal.guide.description'],
            datePublished: GUIDE_PUBLISHED,
            inLanguage: route.locale,
            image,
            author,
            publisher: { '@id': organization },
            mainEntityOfPage: { '@id': `${url}#webpage` }
        })

    if (meta.crumb)
        graph.push({
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Papertrail', item: home },
                { '@type': 'ListItem', position: 2, name: text[meta.crumb], item: url }
            ]
        })

    return { '@context': 'https://schema.org', '@graph': graph }
}

/** Escapes `<` so no message can close the script element early. */
export function structuredDataTag(route: PageRoute, origin: string): string {
    const data = structuredData(route, origin)
    if (!data) return ''
    return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
}
