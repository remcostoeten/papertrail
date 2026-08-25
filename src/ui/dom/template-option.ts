import { el } from '@/ui/dom/el'
import type { Template } from '@/core/types'

/**
 * One tile of the template picker: the thumbnail bars, the label and the hint
 * badge. Shared so the landing page's mock picker cannot drift from the real
 * one — both read `TEMPLATES` and render it the same way.
 */
export function templateOption(template: Template, onPick: () => void): HTMLButtonElement {
    const thumb = el('div', { class: 'tpl-thumb', 'aria-hidden': 'true' })
    template.thumb.forEach(spec => {
        const isAccent = spec.startsWith('acc ')
        const bar = el('i', { class: isAccent ? 'acc' : '' })
        bar.style.cssText += isAccent ? spec.slice(4) : spec
        thumb.appendChild(bar)
    })

    const button = el(
        'button',
        { type: 'button', class: 'tpl-option', 'aria-pressed': 'false', onclick: onPick },
        [
            thumb,
            el('span', { text: template.label }),
            template.hint ? el('em', { class: 'tpl-hint', text: template.hint.badge }) : null
        ]
    )
    if (template.hint) button.setAttribute('data-tip', template.hint.reason)
    button.dataset.tpl = template.key
    return button
}
