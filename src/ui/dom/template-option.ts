import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { el } from '@/ui/dom/el'
import { type Template, type TemplateKey } from '@/core/types'

type TemplateMessages = { label: MessageKey; badge?: MessageKey; reason?: MessageKey }

const TEMPLATE_MESSAGES: Record<TemplateKey, TemplateMessages> = {
    classic: {
        label: 'app.templateClassic',
        badge: 'app.templateClassicBadge',
        reason: 'app.templateClassicReason'
    },
    plain: {
        label: 'app.templatePlain',
        badge: 'app.templatePlainBadge',
        reason: 'app.templatePlainReason'
    },
    ledger: { label: 'app.templateLedger' },
    split: { label: 'app.templateSplit' },
    latex: { label: 'app.templateLatex' },
    compact: { label: 'app.templateCompact' }
}

/** Message keys for a template's name and, where it has one, its hint badge and reason. */
export function templateMessages(key: TemplateKey): TemplateMessages {
    return TEMPLATE_MESSAGES[key]
}

/** A template's name in the active locale, e.g. "Classic". */
export function templateLabel(key: TemplateKey): string {
    return t(TEMPLATE_MESSAGES[key].label)
}

/**
 * One tile of the template picker: the thumbnail bars, the label and the hint
 * badge. Shared so the landing page's mock picker cannot drift from the real
 * one — both read `TEMPLATES` and render it the same way.
 */
export function templateOption(template: Template, onPick: () => void): HTMLButtonElement {
    const messages = TEMPLATE_MESSAGES[template.key]
    const thumb = el('div', { class: 'tpl-thumb', 'aria-hidden': 'true' })
    template.thumb.forEach(spec => {
        const isAccent = spec.startsWith('acc ')
        const bar = el('i', { class: isAccent ? 'acc' : '' })
        bar.style.cssText += isAccent ? spec.slice(4) : spec
        thumb.appendChild(bar)
    })

    const badge = template.hint && messages.badge
    const button = el(
        'button',
        { type: 'button', class: 'tpl-option', 'aria-pressed': 'false', onclick: onPick },
        [
            thumb,
            el('span', { 'data-i18n': messages.label, text: t(messages.label) }),
            badge ? el('em', { class: 'tpl-hint', 'data-i18n': badge, text: t(badge) }) : null
        ]
    )
    if (template.hint && messages.reason) {
        button.setAttribute('data-tip', t(messages.reason))
        button.setAttribute('data-i18n-attr', `data-tip:${messages.reason}`)
    }
    button.dataset.tpl = template.key
    return button
}
