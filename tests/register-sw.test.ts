// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

let register: ReturnType<typeof vi.fn>

async function loadRegister() {
    vi.resetModules()
    return import('@/pwa/register')
}

beforeEach(() => {
    register = vi.fn(async () => ({}))
    Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: { register }
    })
})

afterEach(() => {
    vi.unstubAllEnvs()
    Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('registerServiceWorker', () => {
    it('registers the editor-scoped worker in a production build', async () => {
        vi.stubEnv('PROD', true)
        vi.stubEnv('MODE', 'production')
        const { registerServiceWorker } = await loadRegister()
        registerServiceWorker()
        expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/app' })
    })

    it('does nothing outside a production build', async () => {
        vi.stubEnv('PROD', false)
        vi.stubEnv('MODE', 'development')
        const { registerServiceWorker } = await loadRegister()
        registerServiceWorker()
        expect(register).not.toHaveBeenCalled()
    })

    it('does nothing in the portable build', async () => {
        vi.stubEnv('PROD', true)
        vi.stubEnv('MODE', 'singlefile')
        const { registerServiceWorker } = await loadRegister()
        registerServiceWorker()
        expect(register).not.toHaveBeenCalled()
    })

    it('does nothing where service workers are unsupported', async () => {
        Reflect.deleteProperty(navigator, 'serviceWorker')
        vi.stubEnv('PROD', true)
        vi.stubEnv('MODE', 'production')
        const { registerServiceWorker } = await loadRegister()
        expect(() => registerServiceWorker()).not.toThrow()
        expect(register).not.toHaveBeenCalled()
    })
})
