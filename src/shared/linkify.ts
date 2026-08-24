import { escapeHtml, safeHref } from './sanitize'

// A bare domain with no scheme, no `www.` and no path is only read as a link when its
// suffix cannot plausibly be a file extension or a library name — `socket.io`, `Next.js`
// and `resume.pdf` all read as words, while `remcostoeten.com` reads as a site.
const PATH_TLD = 'com|net|org|io|dev|ai|app|co|me|nl|be|de|fr|es|it|se|uk|eu|info|edu|gov|xyz'
const BARE_TLD = 'com|net|org|nl|be|de|fr|es|it|se|uk|eu|info|edu|gov|me|app|co|xyz'

const LINK = new RegExp(
    [
        String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}`,
        String.raw`(?:https?:\/\/|www\.)[^\s<>]+`,
        String.raw`[\w-]+(?:\.[\w-]+)*\.(?:${PATH_TLD})\/[^\s<>]*`,
        String.raw`[\w-]+(?:\.[\w-]+)*\.(?:${BARE_TLD})\b`
    ].join('|'),
    'gi'
)

const TRAILING = /[.,;:!?'"»)\]}]+$/
const EMAIL_ONLY = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}$/i

/** The target a bare piece of text points at, or '' when it points nowhere clickable. */
export function linkHref(token: string): string {
    if (EMAIL_ONLY.test(token)) return `mailto:${token}`
    return safeHref(token)
}

/**
 * Escapes plain text for the editor and wraps every URL, domain and email address it finds
 * in an anchor. Text that already carries a link must not be passed through here — the
 * caller keeps the real target and only linkifies what came in bare.
 */
export function linkifyHtml(text: string): string {
    let html = ''
    let last = 0
    LINK.lastIndex = 0

    for (let match = LINK.exec(text); match; match = LINK.exec(text)) {
        const token = match[0].replace(TRAILING, '')
        const href = token ? linkHref(token) : ''
        if (!href) {
            LINK.lastIndex = match.index + match[0].length
            continue
        }
        html += escapeHtml(text.slice(last, match.index))
        html += `<a href="${escapeHtml(href)}">${escapeHtml(token)}</a>`
        last = match.index + token.length
        LINK.lastIndex = last
    }

    return html + escapeHtml(text.slice(last))
}
