import { migrate } from '@/core/state'
import type { Draft, Library, Revision, Tombstone } from '@/core/types'

export type LibraryBackup = {
    papertrailLibrary: 1
    exportedAt: number
    library: Library
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object'
}

function isRevision(value: unknown): value is Revision {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.at === 'number' &&
        isRecord(value.data) &&
        (value.label === undefined || typeof value.label === 'string')
    )
}

function isDraft(value: unknown): value is Draft {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.name === 'string' &&
        typeof value.updated === 'number' &&
        isRecord(value.data) &&
        (value.revisions === undefined ||
            (Array.isArray(value.revisions) && value.revisions.every(isRevision)))
    )
}

function isTombstone(value: unknown): value is Tombstone {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.at === 'number' &&
        (value.draft === undefined || isDraft(value.draft))
    )
}

function migrateDraft(draft: Draft): Draft {
    draft.data = migrate(draft.data)
    draft.revisions?.forEach(revision => {
        revision.data = migrate(revision.data)
    })
    return draft
}

export function createLibraryBackup(library: Library, now = Date.now()): LibraryBackup {
    return { papertrailLibrary: 1, exportedAt: now, library: structuredClone(library) }
}

export function parseLibraryBackup(value: unknown): Library | null {
    if (!isRecord(value) || value.papertrailLibrary !== 1 || !isRecord(value.library)) return null
    const candidate = value.library
    if (
        typeof candidate.currentId !== 'string' ||
        !Array.isArray(candidate.drafts) ||
        candidate.drafts.length === 0 ||
        !candidate.drafts.every(isDraft) ||
        (candidate.deleted !== undefined &&
            (!Array.isArray(candidate.deleted) || !candidate.deleted.every(isTombstone)))
    ) {
        return null
    }

    try {
        const library = structuredClone(candidate) as Library
        library.drafts.forEach(migrateDraft)
        library.deleted?.forEach(stone => {
            if (stone.draft) migrateDraft(stone.draft)
        })
        if (!library.drafts.some(draft => draft.id === library.currentId)) {
            library.currentId = library.drafts[0]?.id ?? ''
        }
        return library
    } catch {
        return null
    }
}
