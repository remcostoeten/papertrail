// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { bootApp } from './helpers/app'

async function boot() {
    const harness = await bootApp()
    const locale = await import('@/i18n/locale')
    locale.resetLocale()
    locale.setLocale('en')
    harness.render.renderAll()
    return { ...harness, locale }
}

function sheetName(): Element | null {
    return document.querySelector('#sheet .r-name')
}

function cardTitles(): string[] {
    return Array.from(document.querySelectorAll('#editor .card-title-static')).map(
        node => node.textContent ?? ''
    )
}

beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('editor translation', () => {
    it('renders the editor in Dutch and back without touching resume content', async () => {
        const { app, render, locale } = await boot()
        const titles = app.getState().sections.map(section => section.title)
        expect(cardTitles()).toEqual(['Personal details', 'Add a section'])

        locale.setLocale('nl')
        render.renderAll()

        expect(cardTitles()).toEqual(['Persoonlijke gegevens', 'Sectie toevoegen'])
        expect(document.querySelector('#sectionNav .nav-add')?.textContent).toBe('Sectie toevoegen')
        expect(document.querySelector('[aria-label="Sectie dupliceren"]')).not.toBeNull()
        expect(document.querySelector('[data-nav-id="add-section"] .btn')?.textContent).toBe(
            '+ Werkervaring'
        )

        const inputs = Array.from(
            document.querySelectorAll<HTMLInputElement>('#editor .card-title-input')
        ).map(input => input.value)
        expect(inputs).toEqual(titles)
        expect(app.getState().sections.map(section => section.title)).toEqual(titles)

        locale.setLocale('en')
        render.renderAll()

        expect(cardTitles()).toEqual(['Personal details', 'Add a section'])
        expect(document.querySelector('[aria-label="Duplicate section"]')).not.toBeNull()
    })

    it('keeps the resume content of a newly added section in English', async () => {
        const { app, render, locale } = await boot()
        locale.setLocale('nl')
        render.renderAll()

        const projects = Array.from(
            document.querySelectorAll<HTMLButtonElement>('[data-nav-id="add-section"] .btn')
        ).find(button => button.textContent === '+ Projecten')
        projects?.click()

        expect(app.getState().sections.at(-1)?.title).toBe('Projects')
    })

    it('relabels the preview edit affordances', async () => {
        const { render, locale } = await boot()
        expect(sheetName()?.getAttribute('aria-label')).toBe('Edit your name')

        locale.setLocale('nl')
        render.renderAll()

        expect(sheetName()?.getAttribute('aria-label')).toBe('Bewerk je naam')
    })
})
