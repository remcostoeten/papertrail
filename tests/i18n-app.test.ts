// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { isMessageKey } from '@/i18n/messages'
import { bootApp } from './helpers/app'

class NoopResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}

async function boot() {
    return bootApp(async ({ refresh }) => {
        const chrome = await import('@/app/chrome')
        const drawer = await import('@/ui/drawer/render-drawer-state')
        const toolbar = await import('@/ui/toolbar/render-toolbar')
        const locale = await import('@/i18n/locale')
        const translate = await import('@/i18n/translate-dom')
        chrome.wireChrome()
        drawer.wireDrawerControls()
        toolbar.wireToolbar()
        locale.onLocaleChange(() => {
            translate.translateDom()
            refresh.refreshAll()
        })
        return { locale, translate }
    })
}

function markupKeys(html: string): string[] {
    const keys: string[] = []
    for (const match of html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)) {
        if (match[1]) keys.push(match[1])
    }
    for (const match of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
        for (const pair of (match[1] ?? '').split(';')) {
            const key = pair.split(':')[1]?.trim()
            if (key) keys.push(key)
        }
    }
    return keys
}

beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('ResizeObserver', NoopResizeObserver)
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('app shell translation', () => {
    it('declares every message key app.html references', () => {
        const html = readFileSync(join(process.cwd(), 'app.html'), 'utf8')
        const keys = markupKeys(html)
        expect(keys.length).toBeGreaterThan(100)
        expect(keys.filter(key => !isMessageKey(key))).toEqual([])
    })

    it('keeps English markup unchanged when translated in English', async () => {
        const { translate } = await boot()
        translate.translateDom()
        expect(document.querySelector('#libraryBtn [data-i18n]')?.textContent).toBe('Drafts')
        expect(document.getElementById('undoBtn')?.getAttribute('aria-label')).toBe('Undo')
        expect(document.querySelector('#pdfBtn [data-face="idle"]')?.textContent?.trim()).toBe(
            'Download PDF'
        )
    })

    it('translates the static markup when switching to Dutch', async () => {
        const { locale } = await boot()
        locale.setLocale('nl')
        expect(document.documentElement.lang).toBe('nl')
        expect(document.querySelector('#libraryBtn [data-i18n]')?.textContent).toBe('Concepten')
        const undo = document.getElementById('undoBtn')
        expect(undo?.getAttribute('aria-label')).toBe('Ongedaan maken')
        expect(undo?.dataset.tip).toBe('Ongedaan maken (Ctrl+Z)')
        expect(document.getElementById('menuBlankBtn')?.textContent?.trim()).toBe('Leeg cv')
        expect(document.querySelector('#fontSeg button')?.textContent).toBe('Schreef')
        expect(document.querySelector('#importText')?.getAttribute('placeholder')).toContain(
            'Plak hier'
        )
    })

    it('relabels the built-once toolbar controls on a switch', async () => {
        const { locale } = await boot()
        const font = document.querySelector<HTMLElement>('[data-tool="font"]')
        expect(font?.querySelector('.tool-pop-title')?.textContent).toBe('Typeface')
        expect(font?.querySelector('.tool-btn')?.getAttribute('aria-label')).toBe('Typeface: Serif')

        locale.setLocale('nl')

        expect(font?.querySelector('.tool-pop-title')?.textContent).toBe('Lettertype')
        expect(font?.querySelector('.tool-label span')?.textContent).toBe('Lettertype')
        expect(font?.querySelector('.seg button')?.textContent).toBe('Schreef')
        expect(font?.querySelector('.tool-btn')?.getAttribute('aria-label')).toBe(
            'Lettertype: Schreef'
        )
        expect(font?.querySelector('.tool-btn')?.getAttribute('data-tip')).toBe(
            'Lettertype: Schreef'
        )
        expect(document.querySelector('[data-tool="template"] .tpl-option span')?.textContent).toBe(
            'Klassiek'
        )
        expect(document.querySelector('.tool-more')?.getAttribute('aria-label')).toBe(
            'Alle weergave-instellingen'
        )
        expect(
            document.querySelector('#swatches button.swatch')?.getAttribute('aria-label')
        ).toMatch(/^Accentkleur #/)
    })
})
