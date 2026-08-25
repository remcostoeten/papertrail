import { el } from '@/ui/dom/el'

/** One accent swatch, shared by the editor's picker and the landing mock's. */
export function swatchButton(color: string, onPick: () => void): HTMLButtonElement {
    const button = el('button', {
        type: 'button',
        class: 'swatch',
        'aria-label': `Accent ${color}`,
        'aria-pressed': 'false',
        onclick: onPick
    })
    button.style.background = color
    button.dataset.color = color
    return button
}
