import { byId } from '@/ui/dom/el'
import { primeHistory, recordHistory } from '@/core/history'
import { currentDraft, migrate } from '@/core/state'
import { mergeLibraries, recordDeletion } from '@/core/merge'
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

export function getState(): Resume {
  return state
}

export function switchDraft(id: Uid): void {
  library.currentId = id
  state = migrate(draft().data)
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
  store.save(library)
}

/** Swaps the resume in place, keeping the current draft pointing at it. */
export function replaceState(next: Resume): void {
  state = next
  draft().data = next
}

export function persist(): void {
  draft().updated = Date.now()
  recordHistory(state)
  try {
    store.save(library)
    scheduleLibrarySync(library)
    byId('saveState').textContent = 'Saved'
  } catch {
    byId('saveState').textContent = 'Could not save'
  }
}
