// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountAppMock } from '@/ui/landing/app-mock'

function mount(): ReturnType<typeof actions> {
    document.body.innerHTML = `
        <div id="appMock">
            <div class="workspace">
                <section class="stage"><div id="mockTools"></div></section>
            </div>
        </div>
    `
    const handlers = actions()
    mountAppMock(handlers)
    return handlers
}

function actions() {
    return {
        name: vi.fn(),
        title: vi.fn(),
        template: vi.fn(),
        accent: vi.fn(),
        font: vi.fn(),
        size: vi.fn(),
        spacing: vi.fn(),
        margin: vi.fn(),
        pageSize: vi.fn()
    }
}

function choose(tool: string, label: string): void {
    document.querySelector<HTMLButtonElement>(`[data-tool="${tool}"] .tool-btn`)?.click()
    const option = [
        ...document.querySelectorAll<HTMLButtonElement>(`[data-tool="${tool}"] button`)
    ].find(button => button.textContent === label)
    option?.click()
}

beforeEach(() => {
    document.body.innerHTML = ''
})

describe('landing editor demo', () => {
    it('mounts the same seven appearance controls as the editor', () => {
        mount()

        expect(
            [...document.querySelectorAll<HTMLElement>('#mockTools .tool[data-tool]')].map(
                tool => tool.dataset.tool
            )
        ).toEqual(['template', 'accent', 'font', 'size', 'spacing', 'margin', 'pageSize'])
        expect(document.querySelectorAll('#mockTools .tool-pop')).toHaveLength(7)
    })

    it('wires the visible personal fields to the demo résumé', () => {
        const handlers = mount()
        const name = document.getElementById('demoNameInput') as HTMLInputElement
        const title = document.getElementById('demoTitleInput') as HTMLInputElement

        name.value = 'Mila de Vries'
        name.dispatchEvent(new Event('input', { bubbles: true }))
        title.value = 'Product Developer'
        title.dispatchEvent(new Event('input', { bubbles: true }))

        expect(handlers.name).toHaveBeenCalledWith('Mila de Vries')
        expect(handlers.title).toHaveBeenCalledWith('Product Developer')
    })

    it('wires every appearance control to the demo state actions', () => {
        const handlers = mount()

        choose('template', 'Sidebar')
        choose('font', 'Sans')
        choose('size', 'Large')
        choose('spacing', 'Relaxed')
        choose('margin', 'Wide')
        choose('pageSize', 'US Letter')

        document.querySelectorAll<HTMLButtonElement>('[data-tool="accent"] .swatch')[2]?.click()

        expect(handlers.template).toHaveBeenCalledWith('split')
        expect(handlers.font).toHaveBeenCalledWith('sans')
        expect(handlers.size).toHaveBeenCalledWith('l')
        expect(handlers.spacing).toHaveBeenCalledWith('relaxed')
        expect(handlers.margin).toHaveBeenCalledWith('wide')
        expect(handlers.pageSize).toHaveBeenCalledWith('letter')
        expect(handlers.accent).toHaveBeenCalledWith('#7A3B69')
    })
})
