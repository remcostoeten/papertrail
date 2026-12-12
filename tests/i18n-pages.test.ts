// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { defaultResume } from '@/core/state'
import { MESSAGES, isMessageKey, type MessageKey } from '@/i18n/messages'
import { resetLocale, setLocale } from '@/i18n/locale'
import { translateDom } from '@/i18n/translate-dom'
import { mountAppMock } from '@/ui/landing/app-mock'

const PAGES = [
    'index.html',
    'share.html',
    'features.html',
    'guide.html',
    'changelog.html',
    'privacy.html',
    'terms.html',
    '404.html'
] as const
const TOKEN = 'sharetoken1234567890ab'

function read(file: string): string {
    return readFileSync(join(process.cwd(), file), 'utf8')
}

function parse(file: string): Document {
    return new DOMParser().parseFromString(read(file), 'text/html')
}

function attrPairs(spec: string): [string, string][] {
    return spec
        .split(';')
        .map(pair => pair.split(':').map(part => part.trim()))
        .filter((pair): pair is [string, string] => Boolean(pair[0] && pair[1]))
}

function markupKeys(doc: Document): string[] {
    const keys: string[] = []
    doc.querySelectorAll<HTMLElement>('[data-i18n]').forEach(node =>
        keys.push(node.dataset.i18n ?? '')
    )
    doc.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach(node =>
        keys.push(node.dataset.i18nHtml ?? '')
    )
    doc.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach(node =>
        attrPairs(node.dataset.i18nAttr ?? '').forEach(([, key]) => keys.push(key))
    )
    return keys
}

function collapse(text: string | null): string {
    return (text ?? '').replace(/\s+/g, ' ').trim()
}

function mountShareDocument(): void {
    const html = read('share.html')
    document.body.innerHTML = /<body class="share">([\s\S]*)<\/body>/.exec(html)?.[1] ?? ''
}

async function bootShare(): Promise<void> {
    vi.resetModules()
    mountShareDocument()
    window.history.replaceState(null, '', `/s/${TOKEN}`)

    const state = defaultResume()
    state.personal.name = 'Remco Stoeten'
    const shared = { name: 'Bol.com application', updated: 1700000000000, data: state }
    vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(shared) }))
    )
    vi.stubGlobal('navigator', { sendBeacon: vi.fn(() => true) })

    await import('@/share')
    await vi.waitFor(() => expect(document.getElementById('shareHeading')?.hidden).toBe(false))
}

beforeEach(() => {
    localStorage.clear()
    resetLocale()
    vi.unstubAllGlobals()
    document.documentElement.lang = 'en'
    document.body.innerHTML = ''
})

describe('static page markup', () => {
    it.each(PAGES)('%s only references message keys that exist', file => {
        const unknown = markupKeys(parse(file)).filter(key => !isMessageKey(key))
        expect(unknown).toEqual([])
    })

    it.each(PAGES)('%s keeps its English markup identical to the English messages', file => {
        const doc = parse(file)
        doc.querySelectorAll<HTMLElement>('[data-i18n]').forEach(node => {
            expect(collapse(node.textContent)).toBe(MESSAGES.en[node.dataset.i18n as MessageKey])
        })
        doc.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach(node => {
            attrPairs(node.dataset.i18nAttr ?? '').forEach(([attr, key]) => {
                expect(node.getAttribute(attr)).toBe(MESSAGES.en[key as MessageKey])
            })
        })
    })

    it('translates the landing page into Dutch', () => {
        document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(read('index.html'))?.[1] ?? ''
        setLocale('nl')
        translateDom()

        const title = document.createElement('h1')
        title.innerHTML = MESSAGES.nl['landing.heroTitle']
        expect(document.querySelector('h1')?.innerHTML).toBe(title.innerHTML)
        expect(document.getElementById('demo-profile')?.textContent).toBe(
            MESSAGES.nl['landing.demo.profile']
        )
    })
})

describe('the landing mock', () => {
    it('relabels its chrome in place when the locale changes', () => {
        document.body.innerHTML = `
            <div id="appMock">
                <div class="workspace">
                    <section class="stage"><div id="mockTools"></div></section>
                </div>
            </div>
        `
        mountAppMock({ template: vi.fn(), accent: vi.fn(), font: vi.fn() })
        const toolButton = document.querySelector('[data-tool="template"] .tool-btn')
        expect(toolButton?.getAttribute('aria-label')).toBe('Template')

        setLocale('nl')
        translateDom()

        expect(toolButton?.getAttribute('aria-label')).toBe('Sjabloon')
        expect(document.querySelector('.nav-label')?.textContent).toBe('Persoonlijke gegevens')
    })
})

describe('the share viewer in Dutch', () => {
    it('renders its chrome in the stored locale and follows a switch', async () => {
        localStorage.setItem('papertrail:locale', 'nl')
        await bootShare()

        expect(document.getElementById('shareState')?.textContent).toMatch(/^Gedeeld op /)
        expect(document.querySelector('#copyBtn span')?.textContent).toBe(
            MESSAGES.nl['share.openCopy']
        )
        expect(document.querySelector('[title^="Inzoomen"]')).not.toBeNull()
        expect(document.querySelector('.locale-toggle')).not.toBeNull()

        const locale = await import('@/i18n/locale')
        locale.setLocale('en')

        expect(document.getElementById('shareState')?.textContent).toMatch(/^Shared /)
        expect(document.querySelector('[title^="Zoom in"]')).not.toBeNull()
        expect(document.title).toBe('Bol.com application · Papertrail')
    })
})
