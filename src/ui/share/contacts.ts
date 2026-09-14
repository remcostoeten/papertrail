import { el } from '@/ui/dom/el'
import { t } from '@/i18n/locale'
import { linkHref } from '@/shared/linkify'
import { inlineText } from '@/shared/sanitize'
import type { Personal } from '@/core/types'

const PHONE_LABELS = new Set(['phone', 'tel', 'telephone', 'mobile'])

/**
 * A phone number is the one contact the sheet renders that no linkifier can recognise —
 * it has no scheme and no domain, so its label is the only thing that identifies it.
 */
function hrefFor(label: string, value: string): string {
    if (PHONE_LABELS.has(label)) {
        const dialable = value.replace(/[^\d+]/g, '')
        return dialable.length >= 6 ? `tel:${dialable}` : ''
    }
    return linkHref(value)
}

function chip(label: string, value: string): HTMLElement {
    const href = hrefFor(label, value)
    if (!href) return el('span', { class: 'share-chip', text: value })
    return el('a', {
        class: 'share-chip',
        href,
        rel: 'noopener nofollow',
        target: href.startsWith('http') ? '_blank' : false,
        text: value
    })
}

/**
 * The sheet is a picture of a printed page, where an email address is ink. A reader on a
 * screen wants to click it, so the contacts are repeated once above the sheet as real links.
 */
export function contactBar(personal: Personal): HTMLElement | null {
    const chips = personal.contacts
        .map(contact => ({
            label: contact.label.trim().toLowerCase(),
            value: inlineText(contact.value).trim()
        }))
        .filter(contact => contact.value)
        .map(contact => chip(contact.label, contact.value))

    if (!chips.length) return null
    return el(
        'div',
        {
            class: 'share-chips',
            'aria-label': t('share.contactDetails'),
            'data-i18n-attr': 'aria-label:share.contactDetails'
        },
        chips
    )
}
