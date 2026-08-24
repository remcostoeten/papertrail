import { describe, expect, it } from 'vitest'
import { shareMetaTags } from '../src/index'

const pageUrl = new URL('https://resume.example/s/abc123')

function tags(name: string, data: unknown): Map<string, string> {
    const meta = shareMetaTags(
        {
            name,
            data: JSON.stringify(data),
            updated_at: 0,
            expires_at: null,
            forkable: 0,
            user_id: 'owner'
        },
        pageUrl
    )
    return new Map(
        meta.map(tag => {
            const parsed = /^<meta (?:name|property)="([^"]+)" content="([^"]*)">$/.exec(tag)
            expect(parsed, tag).not.toBeNull()
            return [parsed?.[1] ?? '', parsed?.[2] ?? '']
        })
    )
}

describe('share link preview metadata', () => {
    it('describes who the resume belongs to and points at the card', () => {
        const meta = tags('Bol.com', { personal: { name: 'Ada Lovelace', title: 'Analyst' } })
        expect(meta.get('og:title')).toBe('Bol.com · Papertrail')
        expect(meta.get('og:description')).toBe(
            'Ada Lovelace · Analyst — resume shared from Papertrail.'
        )
        expect(meta.get('description')).toBe(meta.get('og:description'))
        expect(meta.get('twitter:description')).toBe(meta.get('og:description'))
        expect(meta.get('og:image')).toBe('https://resume.example/og.png')
        expect(meta.get('og:image:secure_url')).toBe('https://resume.example/og.png')
        expect(meta.get('twitter:image')).toBe('https://resume.example/og.png')
        expect(meta.get('twitter:image:alt')).toBe('A resume typeset by Papertrail')
        expect(meta.get('og:image:width')).toBe('1200')
        expect(meta.get('og:image:height')).toBe('630')
        expect(meta.get('og:locale')).toBe('en_US')
        expect(meta.get('twitter:card')).toBe('summary_large_image')
        expect(meta.get('og:url')).toBe('https://resume.example/s/abc123')
    })

    it('falls back to generic wording rather than throwing on an unfamiliar snapshot', () => {
        expect(tags('', 'not-an-object').get('og:description')).toBe(
            'A resume shared from Papertrail.'
        )
        expect(tags('', { personal: { name: 42 } }).get('og:title')).toBe('Resume · Papertrail')

        const broken = shareMetaTags(
            {
                name: 'x',
                data: '{oops',
                updated_at: 0,
                expires_at: null,
                forkable: 0,
                user_id: 'owner'
            },
            pageUrl
        )
        expect(broken.join('')).toContain('A resume shared from Papertrail.')
    })

    it('escapes what a person typed into their own name', () => {
        const meta = tags('R&D', { personal: { name: '"><script>', title: '' } })
        expect(meta.get('og:title')).toBe('R&amp;D · Papertrail')
        expect(meta.get('og:description')).toBe(
            '&quot;>&lt;script> — resume shared from Papertrail.'
        )
    })
})
