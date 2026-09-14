import { el } from '@/ui/dom/el'
import { t } from '@/i18n/locale'
import { toInlineHtml } from '@/shared/sanitize'

export type EditTarget = {
    /** Named in the tooltip, so the affordance says what it edits. */
    label: string
    get(): string
    set(value: string): void
    /** Keeps inline markup and line breaks instead of collapsing to a single line. */
    rich?: boolean
    /** Forces a preview rebuild on commit, for values the sheet renders differently than it stores. */
    reflow?: boolean
}

export const targets = new WeakMap<HTMLElement, EditTarget>()

/**
 * Marks a rendered node as the on-sheet face of a resume value. Tagging only — the sheet
 * stays inert until `wireInlineEdit` attaches the handlers, so the read-only share view
 * can render the very same markup without pulling in the editor.
 */
export function editable<T extends HTMLElement>(node: T, target: EditTarget): T {
    targets.set(node, target)
    node.classList.add('r-edit')
    node.tabIndex = 0
    node.setAttribute('aria-label', t('editor.preview.edit', { target: target.label }))
    node.setAttribute('title', t('editor.preview.editHint', { target: target.label }))
    return node
}

export function editSpan(text: string, target: EditTarget): HTMLSpanElement {
    return editable(el('span', { html: toInlineHtml(text) }), target)
}
