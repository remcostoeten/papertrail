// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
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
        template: vi.fn(),
        accent: vi.fn(),
        font: vi.fn()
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
    it('shows the seven editor appearance controls, three of them live', () => {
        mount()

        expect(
            [...document.querySelectorAll<HTMLElement>('#mockTools .tool[data-tool]')].map(
                tool => tool.dataset.tool
            )
        ).toEqual(['template', 'accent', 'font', 'size', 'spacing', 'margin', 'pageSize'])
        expect(
            [...document.querySelectorAll<HTMLElement>('#mockTools .tool-live')].map(
                tool => tool.dataset.tool
            )
        ).toEqual(['template', 'accent', 'font'])
        expect(document.querySelectorAll('#mockTools .tool-pop')).toHaveLength(3)
    })

    it('wires the live controls to the demo state actions', () => {
        const handlers = mount()

        choose('template', 'Sidebar')
        choose('font', 'Sans')
        document.querySelectorAll<HTMLButtonElement>('[data-tool="accent"] .swatch')[2]?.click()

        expect(handlers.template).toHaveBeenCalledWith('split')
        expect(handlers.font).toHaveBeenCalledWith('sans')
        expect(handlers.accent).toHaveBeenCalledWith('#7A3B69')
    })
})
