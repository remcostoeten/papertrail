// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { TOUR_KEY } from '@/core/constants'
import { bootLibraryApp } from './helpers/app'

beforeEach(() => localStorage.clear())

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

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

describe('the first-run start dialog', () => {
    async function openStartDialog(): Promise<HTMLDialogElement> {
        vi.useFakeTimers()
        await bootLibraryApp()
        const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
        const tour = await import('@/ui/tour/tour')
        document.querySelector<HTMLButtonElement>('#customizeBtn')?.focus()
        tour.maybeStartTour()
        vi.advanceTimersByTime(450)
        const dialog = document.querySelector<HTMLDialogElement>('dialog.welcome-tour')
        if (!dialog) throw new Error('start dialog did not open')
        expect(showModal).toHaveBeenCalledOnce()
        return dialog
    }

    it('opens as a labelled modal dialog with focus inside it', async () => {
        const dialog = await openStartDialog()
        expect(dialog.open).toBe(true)
        expect(dialog.getAttribute('role')).toBeNull()
        const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')
        expect(title?.textContent).toBe('How do you want to start?')
        expect(dialog.contains(document.getElementById('welcomeBody'))).toBe(true)
        expect(document.activeElement?.closest('dialog')).toBe(dialog)
    })

    it('closes on Escape, marks the tour seen and hands focus back', async () => {
        const dialog = await openStartDialog()
        const cancel = new Event('cancel', { cancelable: true })
        dialog.dispatchEvent(cancel)
        expect(cancel.defaultPrevented).toBe(true)
        expect(dialog.open).toBe(false)
        expect(localStorage.getItem(TOUR_KEY)).toBe('done')
        expect(document.activeElement).toBe(document.getElementById('customizeBtn'))
        vi.advanceTimersByTime(180)
        expect(dialog.isConnected).toBe(false)
    })

    it('closes from Skip the same way', async () => {
        const dialog = await openStartDialog()
        dialog.querySelector<HTMLButtonElement>('.welcome-dismiss')?.click()
        expect(dialog.open).toBe(false)
        expect(localStorage.getItem(TOUR_KEY)).toBe('done')
        expect(document.activeElement).toBe(document.getElementById('customizeBtn'))
    })
})
