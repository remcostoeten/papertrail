// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vite-plus/test'
import { resetLocale, setLocale } from '@/i18n/locale'
import { isMessageKey } from '@/i18n/messages'
import { translateDom } from '@/i18n/translate-dom'

const PAGES = ['privacy.html', 'terms.html', 'changelog.html', 'features.html', 'guide.html']

function load(page: string): Document {
    const html = readFileSync(resolve(__dirname, '..', page), 'utf8')
    return new DOMParser().parseFromString(html, 'text/html')
}

function keysIn(doc: Document): string[] {
    const keys: string[] = []
    doc.querySelectorAll<HTMLElement>('[data-i18n]').forEach(node =>
        keys.push(node.dataset.i18n ?? '')
    )
    doc.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach(node =>
        keys.push(node.dataset.i18nHtml ?? '')
    )
    doc.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach(node => {
        for (const pair of (node.dataset.i18nAttr ?? '').split(';')) {
            const key = pair.split(':')[1]?.trim()
            if (key) keys.push(key)
        }
    })
    return keys
}

beforeEach(() => {
    localStorage.clear()
    resetLocale()
})

afterEach(() => {
    localStorage.clear()
    resetLocale()
})

describe.each(PAGES)('%s', page => {
    test('every translation key exists', () => {
        const keys = keysIn(load(page))
        expect(keys.length).toBeGreaterThan(0)
        expect(keys.filter(key => !isMessageKey(key))).toEqual([])
    })

    test('has English and Dutch prose blocks', () => {
        const doc = load(page)
        expect(doc.querySelectorAll('main [data-locale="en"]').length).toBeGreaterThan(0)
        expect(doc.querySelectorAll('main [data-locale="nl"]').length).toBe(
            doc.querySelectorAll('main [data-locale="en"]').length
        )
    })

    test('ids are unique', () => {
        const ids = [...load(page).querySelectorAll('[id]')].map(node => node.id)
        expect(ids.length).toBe(new Set(ids).size)
    })

    test('switching to Dutch hides English and reveals Dutch', () => {
        const doc = load(page)
        translateDom(doc)
        const blocks = [...doc.querySelectorAll<HTMLElement>('[data-locale]')]
        expect(blocks.every(node => node.hidden === (node.dataset.locale !== 'en'))).toBe(true)

        setLocale('nl')
        translateDom(doc)
        expect(blocks.every(node => node.hidden === (node.dataset.locale !== 'nl'))).toBe(true)
        expect(doc.querySelector('title')?.textContent).not.toBe('')
    })
})
