import type { Draft, Library, Uid } from '@/core/types'

/**
 * Persistence seam for the draft library.
 *
 * `LocalDraftStore` is the browser-local implementation. A server-backed store
 * can implement the same contract later without touching call sites.
 */
export type DraftStore = {
    load(): Library
    save(library: Library): void
    get(id: Uid): Draft | undefined
    put(draft: Draft): void
    remove(id: Uid): void
}
