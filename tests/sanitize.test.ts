// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import {
    escapeHtml,
    hasInlineMarkup,
    inlineText,
    looksLikeHtml,
    safeHref,
    sanitizeHtml,
    sanitizeInline,
    toInlineHtml,
    toRichHtml
} from '@/shared/sanitize'

describe('safeHref', () => {
    it('keeps http, https and mailto untouched', () => {
        expect(safeHref('https://example.com/a?b=1#c')).toBe('https://example.com/a?b=1#c')
        expect(safeHref('http://example.com')).toBe('http://example.com')
        expect(safeHref('mailto:someone@example.com')).toBe('mailto:someone@example.com')
    })

    it('promotes a bare domain to https', () => {
        expect(safeHref('example.com')).toBe('https://example.com')
        expect(safeHref('sub.example.co.uk/path')).toBe('https://sub.example.co.uk/path')
        expect(safeHref('  example.com  ')).toBe('https://example.com')
    })

    it('rejects javascript, data and other script-bearing schemes', () => {
        expect(safeHref('javascript:alert(1)')).toBe('')
        expect(safeHref('JavaScript:alert(1)')).toBe('')
        expect(safeHref('data:text/html,<script>alert(1)</script>')).toBe('')
        expect(safeHref('vbscript:msgbox(1)')).toBe('')
        expect(safeHref('file:///etc/passwd')).toBe('')
    })

    it('rejects empty and null input', () => {
        expect(safeHref(null)).toBe('')
        expect(safeHref('')).toBe('')
        expect(safeHref('   ')).toBe('')
        expect(safeHref('not a url')).toBe('')
    })
})

describe('escapeHtml', () => {
    it('neutralises the tag delimiters and ampersand', () => {
        expect(escapeHtml('<script>a & b</script>')).toBe('&lt;script&gt;a &amp; b&lt;/script&gt;')
    })

    it('escapes the ampersand before the angle brackets', () => {
        expect(escapeHtml('&lt;')).toBe('&amp;lt;')
    })
})

describe('looksLikeHtml', () => {
    it('recognises markup and plain text apart', () => {
        expect(looksLikeHtml('<b>hi</b>')).toBe(true)
        expect(looksLikeHtml('<br>')).toBe(true)
        expect(looksLikeHtml('a < b and c > d')).toBe(false)
        expect(looksLikeHtml('')).toBe(false)
    })
})

describe('sanitizeHtml', () => {
    it('keeps the allowed rich tags', () => {
        expect(sanitizeHtml('<b>b</b><i>i</i><u>u</u><s>s</s>')).toBe(
            '<b>b</b><i>i</i><u>u</u><s>s</s>'
        )
        expect(sanitizeHtml('<ul><li>one</li><li>two</li></ul>')).toBe(
            '<ul><li>one</li><li>two</li></ul>'
        )
    })

    it('drops a script element and keeps its surroundings', () => {
        expect(sanitizeHtml('a<script>alert(1)</script>b')).toBe('aalert(1)b')
    })

    it('strips event handler attributes', () => {
        expect(sanitizeHtml('<b onclick="alert(1)">x</b>')).toBe('<b>x</b>')
        expect(sanitizeHtml('<p onmouseover="alert(1)" style="color:red">x</p>')).toBe('<p>x</p>')
    })

    it('unwraps a disallowed tag but keeps its text', () => {
        expect(sanitizeHtml('<span class="x">kept</span>')).toBe('kept')
        expect(sanitizeHtml('<h1>heading</h1>')).toBe('heading')
        expect(sanitizeHtml('<table><tr><td>cell</td></tr></table>')).toBe('cell')
    })

    it('removes an image with an onerror payload entirely', () => {
        expect(sanitizeHtml('<img src=x onerror="alert(1)">')).toBe('')
    })

    it('keeps a safe link and drops everything but its href', () => {
        expect(
            sanitizeHtml('<a href="https://example.com" target="_blank" onclick="x()">go</a>')
        ).toBe('<a href="https://example.com">go</a>')
    })

    it('unwraps a link whose href is a javascript URL', () => {
        expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).toBe('click')
        expect(sanitizeHtml('<a href="data:text/html,x">click</a>')).toBe('click')
    })

    it('rewrites a bare-domain href to https', () => {
        expect(sanitizeHtml('<a href="example.com">go</a>')).toBe(
            '<a href="https://example.com">go</a>'
        )
    })

    it('sanitises nested markup all the way down', () => {
        expect(sanitizeHtml('<div><span><b onclick="x()">deep</b></span></div>')).toBe(
            '<div><b>deep</b></div>'
        )
    })

    it('strips comments and other non-element nodes', () => {
        expect(sanitizeHtml('a<!-- comment -->b')).toBe('ab')
    })

    it('is idempotent', () => {
        const dirty =
            '<div onclick="x()"><a href="javascript:1">a</a><b>b</b><script>c</script></div>'
        const once = sanitizeHtml(dirty)
        expect(sanitizeHtml(once)).toBe(once)
    })

    it('leaves plain text alone', () => {
        expect(sanitizeHtml('just text')).toBe('just text')
        expect(sanitizeHtml('')).toBe('')
    })
})

describe('toRichHtml', () => {
    it('escapes plain text and turns newlines into breaks', () => {
        expect(toRichHtml('a & b\nc')).toBe('a &amp; b<br>c')
    })

    it('sanitises anything that looks like markup', () => {
        expect(toRichHtml('<b onclick="x()">bold</b>')).toBe('<b>bold</b>')
    })

    it('returns an empty string for empty or missing input', () => {
        expect(toRichHtml(undefined)).toBe('')
        expect(toRichHtml('')).toBe('')
    })

    it('does not let a script survive either path', () => {
        expect(toRichHtml('<script>alert(1)</script>')).not.toContain('<script')
        expect(toRichHtml('plain <script> text')).not.toContain('<script>')
    })
})

describe('one-line fields', () => {
    it('only treats the inline tags the format bar writes as markup', () => {
        expect(hasInlineMarkup('Staff <b>Engineer</b>')).toBe(true)
        expect(hasInlineMarkup('<a href="https://x.y">site</a>')).toBe(true)
        expect(hasInlineMarkup('Ada <Lovelace> & Co')).toBe(false)
        expect(hasInlineMarkup('C++ <template> wizard')).toBe(false)
        expect(hasInlineMarkup('')).toBe(false)
    })

    it('strips inline markup to text without a DOM and leaves plain values alone', () => {
        expect(inlineText('Staff <b>Engineer</b> &amp; <i>Lead</i>')).toBe('Staff Engineer & Lead')
        expect(inlineText('Ada <Lovelace> & Co')).toBe('Ada <Lovelace> & Co')
    })

    it('keeps inline formatting and collapses blocks and breaks into one line', () => {
        expect(sanitizeInline('Staff <b>Engineer</b>')).toBe('Staff <b>Engineer</b>')
        expect(sanitizeInline('<div>Nina</div><div>Kowalski</div>')).toBe('Nina Kowalski')
        expect(sanitizeInline('Nina<br>Kowalski')).toBe('Nina Kowalski')
        expect(sanitizeInline('<ul><li><b>a</b></li><li>b</li></ul>')).toBe('<b>a</b> b')
        expect(sanitizeInline('<a href="example.com" onclick="x()">site</a>')).toBe(
            '<a href="https://example.com">site</a>'
        )
    })

    it('falls back to plain text once no formatting is left', () => {
        expect(sanitizeInline('  Nina&nbsp;Kowalski ')).toBe('Nina Kowalski')
        expect(sanitizeInline('R&amp;D')).toBe('R&D')
        expect(sanitizeInline('<span>plain</span>')).toBe('plain')
        expect(sanitizeInline('<b></b>')).toBe('')
    })

    it('renders a one-line field escaped unless it carries inline markup', () => {
        expect(toInlineHtml('Ada <Lovelace> & Co')).toBe('Ada &lt;Lovelace&gt; &amp; Co')
        expect(toInlineHtml('Staff <b onclick="x()">Engineer</b>')).toBe('Staff <b>Engineer</b>')
        expect(toInlineHtml('a\nb')).toBe('a\nb')
        expect(toInlineHtml(undefined)).toBe('')
    })
})
