import { LIB_KEY } from '@/core/constants'
import { type Absorbed, absorbLibrary, library, store } from '@/app/store'
import { refreshAll } from '@/app/refresh'
import { renderLibrary } from '@/ui/library/render-library'
import { flushLibrarySync, refetchLibrary, scheduleLibrarySync } from '@/storage/account-sync'
import { noop } from '@/shared/noop'
import type { Library } from '@/core/types'

function redraw(result: Absorbed): void {
    if (result.currentChanged) refreshAll()
    else if (result.changed) renderLibrary()
}

function save(): void {
    try {
        store.save(library)
    } catch {
        noop()
    }
}

function readLibrary(raw: string | null): Library | null {
    if (!raw) return null
    try {
        const parsed = JSON.parse(raw) as Library | null
        return parsed?.drafts?.length ? parsed : null
    } catch {
        noop()
        return null
    }
}

function absorbFromTab(event: StorageEvent): void {
    if (event.key !== LIB_KEY || event.storageArea !== localStorage) return
    const incoming = readLibrary(event.newValue)
    if (!incoming) return
    const result = absorbLibrary(incoming)
    if (result.ahead) {
        save()
        scheduleLibrarySync(library)
    }
    redraw(result)
}

async function absorbFromAccount(): Promise<void> {
    const remote = await refetchLibrary()
    if (!remote) return
    const result = absorbLibrary(remote)
    if (result.changed) save()
    if (result.ahead) scheduleLibrarySync(library)
    redraw(result)
}

function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') flushLibrarySync()
    else void absorbFromAccount()
}

/**
 * @name wireLiveSync
 * @description Keeps the live library in step with other tabs (storage events) and other
 * devices (a refetch when the tab is shown or focused again), and flushes a pending cloud sync
 * when the page is hidden or closed.
 * @example
 * wireLiveSync()
 */
export function wireLiveSync(): void {
    window.addEventListener('storage', absorbFromTab)
    window.addEventListener('pagehide', flushLibrarySync)
    window.addEventListener('focus', () => void absorbFromAccount())
    document.addEventListener('visibilitychange', onVisibilityChange)
}
