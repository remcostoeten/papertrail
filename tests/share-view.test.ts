// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultResume } from '@/core/state'

const TOKEN = 'sharetoken1234567890ab'

function mountShareDocument(): void {
    const html = readFileSync(join(process.cwd(), 'share.html'), 'utf8')
    document.body.innerHTML = /<body class="share">([\s\S]*)<\/body>/.exec(html)?.[1] ?? ''
}

async function bootShare(forkable = false): Promise<{ beacon: ReturnType<typeof vi.fn> }> {
    vi.resetModules()
    mountShareDocument()
    window.history.replaceState(null, '', `/s/${TOKEN}`)

    const state = defaultResume()
    state.personal.name = 'Remco Stoeten'
    state.personal.title = 'Front-end engineer'
    state.personal.contacts = [
        { id: 'c1', label: 'Email', value: 'hi@example.com' },
        { id: 'c2', label: 'Phone', value: '+31 6 1234 5678' },
        { id: 'c3', label: 'Website', value: 'remcostoeten.com' },
        { id: 'c4', label: 'Location', value: 'Lemmer, NL' }
    ]

    const shared = { name: 'Bol.com application', updated: 1700000000000, forkable, data: state }
    vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(shared) }))
    )
    const beacon = vi.fn(() => true)
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon, clipboard: undefined })

    await import('@/share')
    await vi.waitFor(() => expect(document.getElementById('shareHeading')?.hidden).toBe(false))
    return { beacon }
}

beforeEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
})

describe('the share viewer', () => {
    it('names the person above the sheet and renders the sheet itself', async () => {
        await bootShare()
        expect(document.querySelector('.share-title')?.textContent).toBe('Remco Stoeten')
        expect(document.querySelector('.share-subtitle')?.textContent).toBe('Front-end engineer')
        expect(document.querySelector('#sheet .r-name')?.textContent).toBe('Remco Stoeten')
        expect(document.title).toBe('Bol.com application · Papertrail')
    })

    it('publishes the app bar height so the reader controls stick underneath it', async () => {
        await bootShare()
        expect(document.documentElement.style.getPropertyValue('--appbar-h')).toMatch(/^\d+px$/)
    })

    it('repeats the contacts as real links, and leaves unlinkable ones as text', async () => {
        await bootShare()
        const chips = [...document.querySelectorAll('.share-chip')]
        function href(text: string): string | null | undefined {
            return chips.find(chip => chip.textContent === text)?.getAttribute('href')
        }

        expect(href('hi@example.com')).toBe('mailto:hi@example.com')
        expect(href('+31 6 1234 5678')).toBe('tel:+31612345678')
        expect(href('remcostoeten.com')).toBe('https://remcostoeten.com')
        expect(chips.find(chip => chip.textContent === 'Lemmer, NL')?.tagName).toBe('SPAN')
    })

    it('leaves the reader no editing affordances', async () => {
        await bootShare()
        expect(document.querySelectorAll('#sheet .r-edit').length).toBe(0)
    })

    it('zooms by widening the sheet, and remembers the choice', async () => {
        await bootShare()
        function width(): string {
            return document.body.style.getPropertyValue('--share-width')
        }
        expect(width()).toBe('820px')

        document.querySelector<HTMLButtonElement>('[title^="Zoom in"]')?.click()
        expect(width()).toBe('1025px')
        document.querySelector<HTMLButtonElement>('[title^="Zoom out"]')?.click()
        document.querySelector<HTMLButtonElement>('[title^="Zoom out"]')?.click()
        expect(width()).toBe('697px')

        await bootShare()
        expect(width()).toBe('697px')
    })

    it('hides the pager while the resume is one page long', async () => {
        await bootShare()
        expect(document.querySelector<HTMLElement>('.share-tool-group')?.hidden).toBe(true)
    })

    it('offers no fork until the owner has turned it on', async () => {
        await bootShare()
        expect(document.getElementById('copyBtn')?.hidden).toBe(true)
    })

    it('tells the owner when a reader starts a fork, once per browser', async () => {
        const { beacon } = await bootShare(true)
        const button = document.getElementById('copyBtn')
        expect(button?.hidden).toBe(false)

        button?.click()
        expect(beacon).toHaveBeenCalledWith(`/api/shared/${TOKEN}/event`, expect.anything())

        button?.click()
        expect(beacon).toHaveBeenCalledTimes(1)
    })
})
