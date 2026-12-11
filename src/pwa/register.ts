import { noop } from '@/shared/noop'

/**
 * @name registerServiceWorker
 * @description Installs the offline service worker for the editor once the page has loaded.
 * Production builds only: the portable build has no server to fetch `/sw.js` from, and a
 * dev server has no `/sw.js` at all.
 * @example
 * registerServiceWorker()
 */
export function registerServiceWorker(): void {
    if (import.meta.env.MODE === 'singlefile' || !import.meta.env.PROD) return
    if (!('serviceWorker' in navigator)) return
    function register(): void {
        navigator.serviceWorker.register('/sw.js', { scope: '/app' }).catch(noop)
    }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
}
