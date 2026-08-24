import { uid } from '@/shared/uid'
import type { Draft, Library, Resume, Revision, Tombstone, Uid } from '@/core/types'

export const REVISION_LIMIT = 30
export const AUTO_REVISION_INTERVAL = 5 * 60 * 1000

function cloneResume(data: Resume): Resume {
    return JSON.parse(JSON.stringify(data)) as Resume
}

function resumeKey(data: Resume): string {
    return JSON.stringify(data)
}

function uniqueRevisions(revisions: Revision[]): Revision[] {
    const snapshots = new Map<string, Revision>()
    revisions.forEach(revision => {
        const key = resumeKey(revision.data)
        const seen = snapshots.get(key)
        if (!seen || (revision.label && !seen.label)) snapshots.set(key, revision)
    })
    return [...snapshots.values()].sort((a, b) => a.at - b.at).slice(-REVISION_LIMIT)
}

export function revisionsOf(draft: Draft): Revision[] {
    return draft.revisions ?? []
}

export function addRevision(draft: Draft, data: Resume, at: number, label?: string): boolean {
    const snapshot = resumeKey(data)
    if (snapshot === resumeKey(draft.data)) return false
    if (revisionsOf(draft).some(revision => resumeKey(revision.data) === snapshot)) return false

    draft.revisions = uniqueRevisions([
        ...revisionsOf(draft),
        { id: uid(), at, data: cloneResume(data), label }
    ])
    return true
}

export function addAutomaticRevision(draft: Draft, data: Resume, now: number): boolean {
    const latest = revisionsOf(draft).at(-1)
    if (latest && now - latest.at < AUTO_REVISION_INTERVAL) return false
    return addRevision(draft, data, now)
}

export function createNamedRevision(draft: Draft, label: string, now: number): void {
    const revision: Revision = {
        id: uid(),
        at: now,
        data: cloneResume(draft.data),
        label: label.trim() || 'Checkpoint'
    }
    draft.revisions = [...revisionsOf(draft), revision].slice(-REVISION_LIMIT)
}

export function mergeDraftRevisions(winner: Draft, loser: Draft): Draft {
    const revisions = uniqueRevisions([
        ...revisionsOf(winner),
        ...revisionsOf(loser),
        ...(resumeKey(winner.data) === resumeKey(loser.data)
            ? []
            : [
                  {
                      id: uid(),
                      at: loser.updated,
                      data: cloneResume(loser.data),
                      label: 'Other device'
                  }
              ])
    ])
    return { ...winner, revisions: revisions.length ? revisions : undefined }
}

export function restoreRevision(draft: Draft, revisionId: Uid): Resume | null {
    const revision = revisionsOf(draft).find(entry => entry.id === revisionId)
    return revision ? cloneResume(revision.data) : null
}

export function restoreDeleted(library: Library, id: Uid, now: number): Draft | null {
    const stone = (library.deleted ?? []).find(entry => entry.id === id)
    if (!stone?.draft) return null
    const restored = JSON.parse(JSON.stringify(stone.draft)) as Draft
    restored.updated = now
    library.deleted = (library.deleted ?? []).filter(entry => entry.id !== id)
    library.drafts.push(restored)
    library.currentId = restored.id
    return restored
}

export function recoverableDeletions(library: Library): Tombstone[] {
    return (library.deleted ?? []).filter(stone => stone.draft)
}
