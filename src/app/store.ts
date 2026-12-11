import { showNotice } from '@/ui/dom/notice'
import { primeHistory, recordHistory } from '@/core/history'
import { currentDraft, migrate } from '@/core/state'
import { mergeLibraries, recordDeletion, tombstonesOf } from '@/core/merge'
import { addAutomaticRevision } from '@/core/recovery'
import { LocalDraftStore } from '@/storage/local-draft-store'
import { scheduleLibrarySync } from '@/storage/account-sync'
import type { DraftStore } from '@/storage/draft-store'
import type { Draft, Library, Resume, Uid } from '@/core/types'

export const store: DraftStore = new LocalDraftStore()

export const library: Library = store.load()

export function draft(): Draft {
    return currentDraft(library)
}

let state: Resume = migrate(draft().data)
const persistedStates = new Map<Uid, string>([[draft().id, JSON.stringify(state)]])

export function getState(): Resume {
    return state
}

export function switchDraft(id: Uid): void {
    library.currentId = id
    state = migrate(draft().data)
    persistedStates.set(id, JSON.stringify(state))
    primeHistory(state)
}

export function deleteDraft(id: Uid): void {
    recordDeletion(library, id, Date.now())
}

export function mergeLibrary(remote: Library): void {
    const merged = mergeLibraries(library, remote, Date.now())
    library.drafts = merged.drafts
    library.currentId = merged.currentId
    library.deleted = merged.deleted
    state = migrate(draft().data)
    persistedStates.clear()
    library.drafts.forEach(entry => persistedStates.set(entry.id, JSON.stringify(entry.data)))
    store.save(library)
    scheduleLibrarySync(library)
}

export type Absorbed = {
    changed: boolean
    currentChanged: boolean
    ahead: boolean
}

function versionKey(lib: Library): string {
    const drafts = lib.drafts.map(entry => `${entry.id}:${entry.updated}`).sort()
    const stones = tombstonesOf(lib)
        .map(stone => `${stone.id}:${stone.at}`)
        .sort()
    return JSON.stringify([drafts, stones])
}

/**
 * @name absorbLibrary
 * @description Merges a library written by another tab or device into the live one. The live
 * resume and its undo history are kept unless the current draft itself changed. `ahead` says the
 * merged library holds writes the incoming copy lacks, so the caller should save or sync it.
 * Nothing is persisted here, which is what keeps two tabs from echoing each other.
 * @example
 * const result = absorbLibrary(remote)
 * if (result.ahead) store.save(library)
 */
export function absorbLibrary(remote: Library, now = Date.now()): Absorbed {
    const before = versionKey(library)
    const currentId = library.currentId
    const currentUpdated = draft().updated
    const merged = mergeLibraries(library, remote, now)
    const after = versionKey(merged)
    const ahead = after !== versionKey(remote)
    if (after === before) return { changed: false, currentChanged: false, ahead }

    library.drafts = merged.drafts
    library.currentId = merged.currentId
    library.deleted = merged.deleted
    const entry = draft()
    const currentChanged = entry.id !== currentId || entry.updated !== currentUpdated
    library.drafts.forEach(other => {
        if (other.id !== entry.id) persistedStates.set(other.id, JSON.stringify(other.data))
    })
    if (currentChanged) {
        state = migrate(entry.data)
        persistedStates.set(entry.id, JSON.stringify(state))
        primeHistory(state)
    } else {
        entry.data = state
    }
    return { changed: true, currentChanged, ahead }
}

export function replaceLibrary(next: Library, now = Date.now()): void {
    const previous = structuredClone(library)
    const restoredIds = new Set(next.drafts.map(entry => entry.id))
    const removed = library.drafts
        .filter(entry => !restoredIds.has(entry.id))
        .map(entry => ({ id: entry.id, at: now, draft: structuredClone(entry) }))
    next.drafts.forEach((entry, index) => {
        entry.updated = now + index
    })
    library.drafts = next.drafts
    library.currentId = next.currentId
    library.deleted = [...(next.deleted ?? []), ...removed]
    state = migrate(draft().data)
    persistedStates.clear()
    library.drafts.forEach(entry => persistedStates.set(entry.id, JSON.stringify(entry.data)))
    primeHistory(state)
    try {
        store.save(library)
    } catch (error) {
        library.drafts = previous.drafts
        library.currentId = previous.currentId
        library.deleted = previous.deleted
        state = migrate(draft().data)
        persistedStates.clear()
        library.drafts.forEach(entry => persistedStates.set(entry.id, JSON.stringify(entry.data)))
        primeHistory(state)
        throw error
    }
    scheduleLibrarySync(library)
}

/** Swaps the resume in place, keeping the current draft pointing at it. */
export function replaceState(next: Resume): void {
    state = next
    draft().data = next
}

export function persist(): void {
    const entry = draft()
    const now = Date.now()
    const previous = persistedStates.get(entry.id)
    const next = JSON.stringify(state)
    if (previous && previous !== next) {
        addAutomaticRevision(entry, JSON.parse(previous) as Resume, now)
    }
    entry.updated = now
    entry.data = state
    persistedStates.set(entry.id, next)
    recordHistory(state)
    try {
        store.save(library)
        scheduleLibrarySync(library)
    } catch {
        showNotice('Could not save')
    }
}
