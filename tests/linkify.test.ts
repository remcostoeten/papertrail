import { describe, expect, it } from 'vite-plus/test'
import { linkifyHtml } from '@/shared/linkify'

describe('linkifying plain text', () => {
    it('links a full URL and keeps the surrounding words', () => {
        expect(linkifyHtml('See https://example.com/cv for more')).toBe(
            'See <a href="https://example.com/cv">https://example.com/cv</a> for more'
        )
    })

    it('gives a scheme to www and bare domains', () => {
        expect(linkifyHtml('www.example.com')).toBe(
            '<a href="https://www.example.com">www.example.com</a>'
        )
        expect(linkifyHtml('remcostoeten.com')).toBe(
            '<a href="https://remcostoeten.com">remcostoeten.com</a>'
        )
        expect(linkifyHtml('github.com/remcostoeten')).toBe(
            '<a href="https://github.com/remcostoeten">github.com/remcostoeten</a>'
        )
    })

    it('links an email address through mailto', () => {
        expect(linkifyHtml('mail me at a.b+c@example.co.uk.')).toBe(
            'mail me at <a href="mailto:a.b+c@example.co.uk">a.b+c@example.co.uk</a>.'
        )
    })

    it('leaves the sentence punctuation after a link outside it', () => {
        expect(linkifyHtml('Built at https://example.com/work, then left.')).toBe(
            'Built at <a href="https://example.com/work">https://example.com/work</a>, then left.'
        )
    })

    it('leaves file names, library names and prose alone', () => {
        const prose = 'Shipped socket.io on Next.js, see resume.pdf — 99.9% uptime'
        expect(linkifyHtml(prose)).toBe(
            'Shipped socket.io on Next.js, see resume.pdf — 99.9% uptime'
        )
    })

    it('escapes the text it does not link', () => {
        expect(linkifyHtml('a < b & c')).toBe('a &lt; b &amp; c')
        expect(linkifyHtml('<b>example.com</b>')).toBe(
            '&lt;b&gt;<a href="https://example.com">example.com</a>&lt;/b&gt;'
        )
    })

    it('links every occurrence on a line', () => {
        expect(linkifyHtml('me@example.com · github.com/me')).toBe(
            '<a href="mailto:me@example.com">me@example.com</a> · ' +
                '<a href="https://github.com/me">github.com/me</a>'
        )
    })

    it('refuses a scheme that is not http or mailto', () => {
        expect(linkifyHtml('javascript:alert(1)')).toBe('javascript:alert(1)')
    })
})
