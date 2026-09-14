import { t } from '@/i18n/locale'
import { el } from '@/ui/dom/el'

/** The accessible name of an accent swatch in the active locale. */
export function swatchLabel(color: string): string {
    return t('app.accentSwatch', { color })
}

/** One accent swatch, shared by the editor's picker and the landing mock's. */
export function swatchButton(color: string, onPick: () => void): HTMLButtonElement {
    const button = el('button', {
        type: 'button',
        class: 'swatch',
        'aria-label': swatchLabel(color),
        'aria-pressed': 'false',
        onclick: onPick
    })
    button.style.background = color
    button.dataset.color = color
    return button
}
