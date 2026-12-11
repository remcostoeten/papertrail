import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { vi } from 'vite-plus/test'
import type * as AppModule from '@/app/store'
import type * as RefreshModule from '@/app/refresh'
import type * as RenderModule from '@/app/render'

export type AppHarness = {
    app: typeof AppModule
    refresh: typeof RefreshModule
    render: typeof RenderModule
}

type Setup<T extends object> = (harness: AppHarness) => Promise<T> | T

function mountDocument(): void {
    const html = readFileSync(join(process.cwd(), 'app.html'), 'utf8')
    const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? ''
    document.body.innerHTML = body
}

export async function bootApp<T extends object = Record<never, never>>(
    setup?: Setup<T>
): Promise<AppHarness & T> {
    vi.resetModules()
    mountDocument()

    const [refresh, render, app] = await Promise.all([
        import('@/app/refresh'),
        import('@/app/render'),
        import('@/app/store')
    ])
    const harness = { app, refresh, render }
    refresh.setRefreshers({
        all: render.renderAll,
        preview: render.renderPreviewOnly,
        editor: render.renderEditorOnly
    })
    const additions = setup ? await setup(harness) : ({} as T)
    render.renderAll()
    return { ...harness, ...additions }
}

export async function bootLibraryApp(): Promise<AppHarness> {
    return bootApp(async () => {
        const chrome = await import('@/app/chrome')
        const library = await import('@/ui/library/render-library')
        chrome.wireChrome()
        library.wireLibrary()
        return {}
    })
}
