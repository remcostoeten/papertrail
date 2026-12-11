// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
    getLocale,
    localeTag,
    onLocaleChange,
    plural,
    resetLocale,
    setLocale,
    t
} from '@/i18n/locale'
import { MESSAGES } from '@/i18n/messages'
import { translateDom } from '@/i18n/translate-dom'
import { buildLocaleToggle, mountLocaleToggles } from '@/ui/dom/locale-toggle'

function placeholders(text: string): (string | undefined)[] {
    return [...text.matchAll(/\{(\w+)\}/g)]
        .map(match => match[1])
        .sort((a, b) => (a ?? '').localeCompare(b ?? ''))
}

function preferLanguages(languages: string[]): void {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
}

beforeEach(() => {
    localStorage.clear()
    resetLocale()
    document.body.innerHTML = ''
    delete document.documentElement.dataset.serverLocale
    document.cookie = 'papertrail_locale=; Path=/; Max-Age=0'
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('locale detection', () => {
    it('follows the first English or Dutch browser preference', () => {
        preferLanguages(['de-DE', 'nl-BE', 'en-US'])
        expect(getLocale()).toBe('nl')
    })

    it('falls back to English when neither is preferred', () => {
        preferLanguages(['fr-FR'])
        expect(getLocale()).toBe('en')
    })

    it('lets a stored choice win over the browser', () => {
        preferLanguages(['en-US'])
        localStorage.setItem('papertrail:locale', 'nl')
        expect(getLocale()).toBe('nl')
    })

    it('trusts the locale the server rendered over the browser', () => {
        preferLanguages(['en-US'])
        document.documentElement.dataset.serverLocale = 'nl'
        expect(getLocale()).toBe('nl')
    })

    it('keeps the served language on the page but rewrites the cookie from the stored choice', () => {
        preferLanguages(['en-US'])
        localStorage.setItem('papertrail:locale', 'nl')
        document.documentElement.dataset.serverLocale = 'en'
        expect(getLocale()).toBe('en')
        expect(document.cookie).toContain('papertrail_locale=nl')
    })

    it('ignores a stored value that is not a locale', () => {
        preferLanguages(['en-US'])
        localStorage.setItem('papertrail:locale', 'fr')
        expect(getLocale()).toBe('en')
    })
})

describe('switching locale', () => {
    it('persists, updates <html lang> and notifies once per real change', () => {
        preferLanguages(['en-US'])
        const listener = vi.fn()
        onLocaleChange(listener)

        setLocale('nl')
        setLocale('nl')

        expect(listener).toHaveBeenCalledTimes(1)
        expect(listener).toHaveBeenCalledWith('nl')
        expect(localStorage.getItem('papertrail:locale')).toBe('nl')
        expect(document.documentElement.lang).toBe('nl')
        expect(localeTag()).toBe('nl-NL')
    })

    it('stops notifying after unsubscribing', () => {
        preferLanguages(['en-US'])
        const listener = vi.fn()
        const off = onLocaleChange(listener)
        off()
        setLocale('nl')
        expect(listener).not.toHaveBeenCalled()
    })
})

describe('messages', () => {
    it('gives Dutch a value for every English key', () => {
        expect(Object.keys(MESSAGES.nl).sort()).toEqual(Object.keys(MESSAGES.en).sort())
        for (const value of Object.values(MESSAGES.nl)) expect(value.trim()).not.toBe('')
    })

    it('keeps the same placeholders in both languages', () => {
        for (const [key, english] of Object.entries(MESSAGES.en)) {
            const dutch = MESSAGES.nl[key as keyof typeof MESSAGES.nl]
            expect(placeholders(dutch), key).toEqual(placeholders(english))
        }
    })

    it('fills placeholders and picks plural forms', () => {
        preferLanguages(['en-US'])
        const en = MESSAGES.en as Record<string, string>
        const original = { one: en['common.language'], other: en['common.home'] }
        en['common.language'] = '{count} language in {where}'
        en['common.home'] = '{count} languages in {where}'
        try {
            expect(t('common.language', { count: 1, where: 'NL' })).toBe('1 language in NL')
            expect(t('common.language')).toBe('{count} language in {where}')
            expect(plural(2, 'common.language', 'common.home', { where: 'BE' })).toBe(
                '2 languages in BE'
            )
            expect(plural(1, 'common.language', 'common.home', { where: 'BE' })).toBe(
                '1 language in BE'
            )
        } finally {
            en['common.language'] = original.one ?? ''
            en['common.home'] = original.other ?? ''
        }
    })
})

describe('translateDom', () => {
    it('applies text, html, attribute and locale-block hooks', () => {
        preferLanguages(['en-US'])
        document.body.innerHTML = `
            <a data-i18n="common.openApp">Open app</a>
            <p data-i18n-html="common.privacy"></p>
            <nav data-i18n-attr="aria-label:common.footerNav; data-tip:common.home"></nav>
            <div data-locale="en">English prose</div>
            <div data-locale="nl" hidden>Nederlandse tekst</div>
        `
        setLocale('nl')
        translateDom()

        expect(document.querySelector('a')?.textContent).toBe('App openen')
        expect(document.querySelector('p')?.innerHTML).toBe('Privacy')
        expect(document.querySelector('nav')?.getAttribute('aria-label')).toBe('Voettekst')
        expect(document.querySelector('nav')?.getAttribute('data-tip')).toBe('Home')
        expect(document.querySelector<HTMLElement>('[data-locale="en"]')?.hidden).toBe(true)
        expect(document.querySelector<HTMLElement>('[data-locale="nl"]')?.hidden).toBe(false)
    })

    it('leaves an element alone when its key is unknown', () => {
        preferLanguages(['en-US'])
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        document.body.innerHTML = '<span data-i18n="nope.missing">kept</span>'
        translateDom()
        expect(document.querySelector('span')?.textContent).toBe('kept')
    })
})

describe('locale toggle', () => {
    it('replaces placeholders and switches locale on click', () => {
        preferLanguages(['en-US'])
        document.body.innerHTML = '<header><span data-locale-toggle></span></header>'
        mountLocaleToggles()

        const buttons = [...document.querySelectorAll<HTMLButtonElement>('.locale-option')]
        expect(buttons.map(button => button.textContent)).toEqual(['EN', 'NL'])
        expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual([
            'true',
            'false'
        ])

        buttons[1]?.click()

        expect(getLocale()).toBe('nl')
        expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual([
            'false',
            'true'
        ])
        expect(document.querySelector('.locale-toggle')?.getAttribute('aria-label')).toBe('Taal')
    })

    it('labels each option in its own language', () => {
        preferLanguages(['nl-NL'])
        const toggle = buildLocaleToggle()
        const [en, nl] = toggle.querySelectorAll('button')
        expect(en?.getAttribute('lang')).toBe('en')
        expect(en?.getAttribute('aria-label')).toBe('EN, English')
        expect(nl?.getAttribute('aria-label')).toBe('NL, Nederlands')
    })
})
