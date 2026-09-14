import { isMessageKey } from '@/i18n/messages'
import { getLocale, t } from '@/i18n/locale'

function message(key: string): string | null {
    if (isMessageKey(key)) return t(key)
    console.warn(`[i18n] unknown message key "${key}"`)
    return null
}

/**
 * Translates static markup in place. Supported hooks:
 * - `data-i18n="key"` replaces the element's text, so keep icons outside that element;
 * - `data-i18n-html="key"` replaces its markup, for messages carrying inline tags;
 * - `data-i18n-attr="aria-label:key; data-tip:key"` sets attributes;
 * - `data-locale="nl"` blocks are shown only in that locale, for long-form prose.
 */
export function translateDom(root: ParentNode = document): void {
    const locale = getLocale()
    root.querySelectorAll<HTMLElement>('[data-i18n]').forEach(node => {
        const text = message(node.dataset.i18n ?? '')
        if (text !== null) node.textContent = text
    })
    root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach(node => {
        const html = message(node.dataset.i18nHtml ?? '')
        if (html !== null) node.innerHTML = html
    })
    root.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach(node => {
        for (const pair of (node.dataset.i18nAttr ?? '').split(';')) {
            const [attr, key] = pair.split(':').map(part => part.trim())
            if (!attr || !key) continue
            const value = message(key)
            if (value !== null) node.setAttribute(attr, value)
        }
    })
    root.querySelectorAll<HTMLElement>('[data-locale]').forEach(node => {
        node.hidden = node.dataset.locale !== locale
    })
}
