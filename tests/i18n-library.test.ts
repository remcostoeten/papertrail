// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { bootLibraryApp } from './helpers/app'

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const node = document.getElementById(id)
    if (!node) throw new Error(`missing #${id}`)
    return node as T
}

async function bootInEnglish() {
    const harness = await bootLibraryApp()
    const locale = await import('@/i18n/locale')
    locale.resetLocale()
    locale.setLocale('en')
    locale.onLocaleChange(() => harness.refresh.refreshAll())
    return { ...harness, locale }
}

beforeEach(() => {
    localStorage.clear()
})

describe('the library drawer in Dutch', () => {
    it('relabels the open drawer on a language switch and back', async () => {
        const { locale } = await bootInEnglish()
        byId('libraryBtn').click()

        expect(byId('libCount').textContent).toBe('1 draft')
        expect(byId('libList').textContent).toContain('Editing')

        locale.setLocale('nl')

        expect(byId('libCount').textContent).toBe('1 concept')
        expect(byId('exampleBtn').textContent).toBe('Voorbeeld')
        expect(byId('libList').textContent).toContain('Bezig')
        expect(byId('libList').textContent).toContain('Zojuist bijgewerkt')
        expect(byId('templateGallery').textContent).toContain('Klassiek')

        locale.setLocale('en')

        expect(byId('libCount').textContent).toBe('1 draft')
        expect(byId('libList').textContent).toContain('Updated just now')
        expect(byId('templateGallery').textContent).toContain('Classic')
    })

    it('rewords an import error that is already on screen', async () => {
        const { locale } = await bootInEnglish()
        byId('libraryBtn').click()

        byId<HTMLTextAreaElement>('importText').value = 'not json'
        byId('importBtn').click()
        expect(byId('importError').textContent).toMatch(/valid JSON/)

        locale.setLocale('nl')

        expect(byId('importError').textContent).toMatch(/kan niet worden gelezen/)
    })

    it('translates importer warnings, keeping their parameters', async () => {
        const { locale } = await bootInEnglish()
        const { translateImportMessage } = await import('@/ui/library/import-messages')
        const warning = '“Referenties” had no table, so it came in as plain text.'

        expect(translateImportMessage(warning)).toBe(warning)
        locale.setLocale('nl')
        expect(translateImportMessage(warning)).toBe(
            'In “Referenties” is geen tabel gevonden, dus het staat nu als gewone tekst op je cv.'
        )
        expect(translateImportMessage('Something unforeseen.')).toBe('Something unforeseen.')
    })
})
