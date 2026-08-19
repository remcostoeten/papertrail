import { byId } from '@/dom/el'
import { primeHistory, recordHistory } from '@/history'
import { currentDraft, migrate } from '@/state'
import { LocalDraftStore } from '@/storage/local-draft-store'
import type { DraftStore } from '@/storage/draft-store'
import type { Draft, Library, Resume, Uid } from '@/types'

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
    byId('saveState').textContent = 'Saved'
  } catch {
    byId('saveState').textContent = 'Could not save'
  }
}
