// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { bootLibraryApp } from './helpers/app'

beforeEach(() => localStorage.clear())

describe('keyboard and screen-reader access', () => {
    it('connects labels, isolates drawers, restores focus, and navigates menus', async () => {
        await bootLibraryApp()
        const label = document.querySelector<HTMLLabelElement>('#editor .field label[for]')
        const control = label?.htmlFor ? document.getElementById(label.htmlFor) : null
        expect(label?.textContent).toBe('Full name')
        expect(control?.tagName).toBe('INPUT')

        const customize = document.querySelector<HTMLButtonElement>('#customizeBtn')
        const drawer = document.querySelector<HTMLElement>('#drawer')
        customize?.focus()
        customize?.click()
        await Promise.resolve()
        expect(drawer?.inert).toBe(false)
        expect(drawer?.getAttribute('aria-hidden')).toBe('false')
        expect(document.activeElement).toBe(document.getElementById('drawerClose'))

        drawer?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(drawer?.inert).toBe(true)
        expect(document.activeElement).toBe(customize)

        const newButton = document.querySelector<HTMLButtonElement>('#newBtn')
        newButton?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
        await Promise.resolve()
        expect(document.activeElement).toBe(document.getElementById('menuBlankBtn'))

        document.activeElement?.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'End', bubbles: true })
        )
        expect(document.activeElement).toBe(document.getElementById('menuPasteImportBtn'))
    })

    it('closes the appearance drawer from its own Close button and hands focus back', async () => {
        await bootLibraryApp()
        const customize = document.querySelector<HTMLButtonElement>('#customizeBtn')
        const drawer = document.querySelector<HTMLElement>('#drawer')
        customize?.focus()
        customize?.click()
        await Promise.resolve()
        expect(drawer?.inert).toBe(false)
        expect(document.activeElement).toBe(document.getElementById('drawerClose'))

        document.getElementById('drawerClose')?.click()
        expect(drawer?.inert).toBe(true)
        expect(customize?.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(customize)
    })
})
