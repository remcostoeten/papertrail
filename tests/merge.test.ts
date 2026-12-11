import { describe, expect, it } from 'vite-plus/test'
import { TOMBSTONE_TTL, mergeLibraries, pruneTombstones, recordDeletion } from '@/core/merge'
import { defaultResume } from '@/core/state'
import type { Library } from '@/core/types'

const NOW = 1_700_000_000_000

function draft(id: string, updated: number) {
    return { id, name: id, updated, data: defaultResume() }
}

function library(drafts: ReturnType<typeof draft>[], currentId = drafts[0]?.id ?? ''): Library {
    return { drafts, currentId }
}

describe('merging two libraries', () => {
    it('keeps the newer copy of a draft edited on both devices', () => {
        const local = library([draft('a', NOW - 500)])
        const remote = library([draft('a', NOW - 100)])

        const merged = mergeLibraries(local, remote, NOW)
        expect(merged.drafts).toHaveLength(1)
        expect(merged.drafts[0]?.updated).toBe(NOW - 100)
    })

    it('takes the union of drafts each device knows about', () => {
        const merged = mergeLibraries(library([draft('a', NOW)]), library([draft('b', NOW)]), NOW)
        expect(merged.drafts.map(entry => entry.id).sort()).toEqual(['a', 'b'])
    })

    it('keeps the local current draft when it survived the merge', () => {
        const local = library([draft('a', NOW), draft('b', NOW)], 'b')
        const merged = mergeLibraries(local, library([draft('a', NOW)], 'a'), NOW)
        expect(merged.currentId).toBe('b')
    })
})

describe('deletions survive a sync', () => {
    it('does not resurrect a draft the other device still has', () => {
        const local = library([draft('a', NOW - 1000), draft('b', NOW - 1000)])
        recordDeletion(local, 'b', NOW - 500)

        const remote = library([draft('a', NOW - 1000), draft('b', NOW - 1000)])
        const merged = mergeLibraries(local, remote, NOW)

        expect(merged.drafts.map(entry => entry.id)).toEqual(['a'])
        expect(merged.deleted?.[0]?.id).toBe('b')
        expect(merged.deleted?.[0]?.at).toBe(NOW - 500)
        expect(merged.deleted?.[0]?.draft?.name).toBe('b')
    })

    it('keeps the older conflicting edit in the winning draft history', () => {
        const localDraft = draft('a', NOW - 500)
        localDraft.data.personal.name = 'Local copy'
        const remoteDraft = draft('a', NOW - 100)
        remoteDraft.data.personal.name = 'Remote copy'

        const merged = mergeLibraries(library([localDraft]), library([remoteDraft]), NOW)
        expect(merged.drafts[0]?.data.personal.name).toBe('Remote copy')
        expect(
            merged.drafts[0]?.revisions?.some(
                revision => revision.data.personal.name === 'Local copy'
            )
        ).toBe(true)
    })

    it('brings a draft back when it was edited after the delete', () => {
        const local = library([draft('a', NOW - 1000)])
        recordDeletion(local, 'b', NOW - 500)

        const remote = library([draft('a', NOW - 1000), draft('b', NOW - 100)])
        const merged = mergeLibraries(local, remote, NOW)

        expect(merged.drafts.map(entry => entry.id).sort()).toEqual(['a', 'b'])
    })

    it('moves the current pointer off a draft that was deleted elsewhere', () => {
        const remote = library([draft('a', NOW), draft('b', NOW)])
        recordDeletion(remote, 'b', NOW + 1)

        const merged = mergeLibraries(library([draft('b', NOW)], 'b'), remote, NOW)
        expect(merged.currentId).toBe('a')
    })

    it('forgets a tombstone once every device has long since seen it', () => {
        const stones = [
            { id: 'old', at: NOW - TOMBSTONE_TTL - 1 },
            { id: 'recent', at: NOW - 1000 }
        ]
        expect(pruneTombstones(stones, NOW).map(stone => stone.id)).toEqual(['recent'])
    })
})
