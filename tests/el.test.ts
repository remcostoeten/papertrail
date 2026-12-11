// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { el } from '@/ui/dom/el'

describe('el', () => {
    it('leaves null, undefined and false attributes off the element', () => {
        const button = el('button', {
            disabled: false,
            hidden: undefined,
            title: null,
            'aria-label': 'Share'
        })
        expect(button.hasAttribute('disabled')).toBe(false)
        expect(button.hasAttribute('hidden')).toBe(false)
        expect(button.hasAttribute('title')).toBe(false)
        expect(button.getAttribute('aria-label')).toBe('Share')
    })

    it('keeps truthy values, including 0 and empty strings, as attributes', () => {
        const input = el('input', { disabled: true, tabindex: 0, value: '' })
        expect(input.hasAttribute('disabled')).toBe(true)
        expect(input.getAttribute('tabindex')).toBe('0')
        expect(input.hasAttribute('value')).toBe(true)
    })

    it('routes text, html and on* keys away from attributes', () => {
        let clicks = 0
        const node = el('div', { text: 'hi', onclick: () => clicks++ })
        expect(node.textContent).toBe('hi')
        expect(node.hasAttribute('text')).toBe(false)
        expect(node.hasAttribute('onclick')).toBe(false)
        node.click()
        expect(clicks).toBe(1)
    })
})
