// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { bootLibraryApp } from './helpers/app'

function click(id: string): void {
    document.getElementById(id)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('the example resumes', () => {
    it('loads the first example into a draft of its own', async () => {
        const { app } = await bootLibraryApp()
        const own = app.library.currentId

        click('exampleBtn')

        expect(app.library.drafts.length).toBe(2)
        expect(app.draft().sample).toBe('designer')
        expect(app.getState().settings.template).toBe('split')
        expect(app.library.currentId).not.toBe(own)
        expect(document.getElementById('clearExampleBtn')?.hidden).toBe(false)
        expect(document.getElementById('exampleBtn')?.textContent).toBe('Next example')
    })

    it('cycles in place rather than adding a draft per example', async () => {
        const { app } = await bootLibraryApp()

        click('exampleBtn')
        const exampleId = app.library.currentId
        click('exampleBtn')

        expect(app.library.drafts.length).toBe(2)
        expect(app.library.currentId).toBe(exampleId)
        expect(app.draft().sample).toBe('engineer')
        expect(app.getState().settings.template).toBe('compact')
    })

    it('wraps back to the first example', async () => {
        const { app } = await bootLibraryApp()
        const { SAMPLES } = await import('@/core/samples')

        SAMPLES.forEach(() => click('exampleBtn'))
        click('exampleBtn')

        expect(app.draft().sample).toBe(SAMPLES[0]?.key)
    })

    it('clears the example and returns to the draft that was open', async () => {
        const { app } = await bootLibraryApp()
        const own = app.library.currentId

        click('exampleBtn')
        click('clearExampleBtn')

        expect(app.library.drafts.length).toBe(1)
        expect(app.library.currentId).toBe(own)
        expect(app.draft().sample).toBeUndefined()
        expect(document.getElementById('clearExampleBtn')?.hidden).toBe(true)
        expect(app.library.deleted?.length).toBe(1)
    })

    it('leaves an editable draft behind when the example was the only one', async () => {
        const { app } = await bootLibraryApp()

        click('exampleBtn')
        const own = app.library.drafts.find(entry => !entry.sample)
        if (own) app.deleteDraft(own.id)

        click('clearExampleBtn')

        expect(app.library.drafts.length).toBe(1)
        expect(app.draft().sample).toBeUndefined()
        expect(app.draft().name).toBe('Untitled draft')
    })
})
