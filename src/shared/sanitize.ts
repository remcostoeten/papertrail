const RICH_TAGS = new Set([
    'B',
    'STRONG',
    'I',
    'EM',
    'U',
    'S',
    'BR',
    'UL',
    'OL',
    'LI',
    'P',
    'DIV',
    'A'
])

export function safeHref(href: string | null): string {
    const value = (href ?? '').trim()
    if (/^(https?:|mailto:)/i.test(value)) return value
    if (/^[\w.-]+\.[a-z]{2,}([/?#].*)?$/i.test(value)) return `https://${value}`
    return ''
}

const EMPTY_RICH = /^(\s|<br>|<div><\/div>|<div><br><\/div>|<p><\/p>|<p><br><\/p>)*$/i

/** True when rich markup carries no text, so an emptied field stores '' rather than stray tags. */
export function isEmptyRich(html: string): boolean {
    return EMPTY_RICH.test(html)
}

export function escapeHtml(s: string): string {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function looksLikeHtml(s: string): boolean {
    return /<[a-z][\s\S]*>/i.test(s || '')
}

const INLINE_TAG = /<\/?(b|strong|i|em|u|s|a)(\s[^>]*)?>/i
const ANY_TAG = /<\/?[a-z][^>]*>/gi
const ENTITIES: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&nbsp;': ' '
}

/**
 * True when a one-line field carries inline formatting. Short fields are plain text unless
 * they hold one of the inline tags the format bar writes, so a literal `<Lead>` in a job
 * title stays a literal and never trips the HTML path the way `looksLikeHtml` would.
 */
export function hasInlineMarkup(s: string): boolean {
    return INLINE_TAG.test(s || '')
}

/** The text of a one-line field with its inline formatting dropped, without needing a DOM. */
export function inlineText(s: string): string {
    if (!hasInlineMarkup(s)) return s
    return s
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(ANY_TAG, '')
        .replace(/&[a-z#0-9]+;/gi, match => ENTITIES[match.toLowerCase()] ?? ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function clean(parent: Node): void {
    Array.from(parent.childNodes).forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) return
        if (node.nodeType !== Node.ELEMENT_NODE) {
            parent.removeChild(node)
            return
        }
        const element = node as Element
        clean(element)

        function unwrap(): void {
            while (element.firstChild) parent.insertBefore(element.firstChild, element)
            parent.removeChild(element)
        }

        function stripAttributes(): void {
            while (element.attributes.length) {
                const attr = element.attributes[0]
                if (!attr) break
                element.removeAttribute(attr.name)
            }
        }

        if (element.tagName === 'A') {
            const href = safeHref(element.getAttribute('href'))
            stripAttributes()
            if (href) element.setAttribute('href', href)
            else unwrap()
        } else if (RICH_TAGS.has(element.tagName)) {
            stripAttributes()
        } else {
            unwrap()
        }
    })
}

export function sanitizeHtml(html: string): string {
    const tpl = document.createElement('template')
    tpl.innerHTML = html
    clean(tpl.content)
    const wrap = document.createElement('div')
    wrap.appendChild(tpl.content)
    return wrap.innerHTML
}

export function toRichHtml(s: string | undefined): string {
    if (!s) return ''
    return looksLikeHtml(s) ? sanitizeHtml(s) : escapeHtml(s).replace(/\n/g, '<br>')
}

const INLINE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'A'])

function flattenBlocks(parent: Node): void {
    Array.from(parent.childNodes).forEach(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return
        const element = node as Element
        flattenBlocks(element)
        if (INLINE_TAGS.has(element.tagName)) {
            if (!element.textContent) parent.removeChild(element)
            return
        }
        parent.insertBefore(document.createTextNode(' '), element)
        while (element.firstChild) parent.insertBefore(element.firstChild, element)
        parent.replaceChild(document.createTextNode(' '), element)
    })
}

/**
 * Reduces edited markup to what a one-line field may hold: bold, italic, underline, strike
 * and links on a single line. Blocks and line breaks collapse into spaces, and a value left
 * with no formatting comes back as plain text so the model only carries markup it needs.
 */
export function sanitizeInline(html: string): string {
    const host = document.createElement('div')
    host.innerHTML = sanitizeHtml(html.replace(/&nbsp;|\u00a0/g, ' '))
    flattenBlocks(host)
    host.normalize()
    if (!host.querySelector('*')) return (host.textContent ?? '').replace(/\s+/g, ' ').trim()
    return host.innerHTML.replace(/\s+/g, ' ').trim()
}

/** Renders a one-line field for the sheet: inline markup sanitised, anything else escaped. */
export function toInlineHtml(s: string | undefined): string {
    if (!s) return ''
    return hasInlineMarkup(s) ? sanitizeInline(s) : escapeHtml(s)
}
