import { describe, expect, it } from 'vite-plus/test'
import {
    AUTO_REVISION_INTERVAL,
    REVISION_LIMIT,
    addAutomaticRevision,
    createNamedRevision,
    mergeDraftRevisions,
    restoreDeleted,
    restoreRevision
} from '@/core/recovery'
import { recordDeletion } from '@/core/merge'
import { defaultResume } from '@/core/state'
import type { Draft, Library, Resume } from '@/core/types'

const NOW = 1_700_000_000_000

function resume(name: string): Resume {
    const data = defaultResume()
    data.personal.name = name
    return data
}

function draft(name = 'Current'): Draft {
    return { id: 'draft', name, updated: NOW, data: resume(name) }
}

describe('persistent revisions', () => {
    it('records the state before an edit and throttles automatic checkpoints', () => {
        const entry = draft('After')
        expect(addAutomaticRevision(entry, resume('Before'), NOW)).toBe(true)
        expect(addAutomaticRevision(entry, resume('Between'), NOW + 1000)).toBe(false)
        expect(addAutomaticRevision(entry, resume('Later'), NOW + AUTO_REVISION_INTERVAL)).toBe(
            true
        )
        expect(entry.revisions?.map(revision => revision.data.personal.name)).toEqual([
            'Before',
            'Later'
        ])
    })

    it('keeps a bounded number of named checkpoints', () => {
        const entry = draft()
        for (let index = 0; index < REVISION_LIMIT + 4; index += 1) {
            entry.data.personal.name = String(index)
            createNamedRevision(entry, `Version ${index}`, NOW + index)
        }
        expect(entry.revisions).toHaveLength(REVISION_LIMIT)
        expect(entry.revisions?.[0]?.label).toBe('Version 4')
    })

    it('restores a cloned snapshot without mutating the checkpoint', () => {
        const entry = draft('After')
        addAutomaticRevision(entry, resume('Before'), NOW)
        const id = entry.revisions?.[0]?.id ?? ''
        const restored = restoreRevision(entry, id)
        expect(restored?.personal.name).toBe('Before')
        if (restored) restored.personal.name = 'Changed again'
        expect(entry.revisions?.[0]?.data.personal.name).toBe('Before')
    })

    it('preserves the losing device copy as a revision', () => {
        const older = draft('Older device')
        const newer = draft('Newer device')
        newer.updated = NOW + 1000
        const merged = mergeDraftRevisions(newer, older)
        expect(merged.data.personal.name).toBe('Newer device')
        expect(
            merged.revisions?.some(revision => revision.data.personal.name === 'Older device')
        ).toBe(true)
    })
})

describe('recoverable deletion', () => {
    it('retains and restores the complete deleted draft', () => {
        const entry = draft()
        createNamedRevision(entry, 'Ready to send', NOW)
        const fallback: Draft = {
            id: 'fallback',
            name: 'Fallback',
            updated: NOW,
            data: resume('Fallback')
        }
        const library: Library = { drafts: [entry, fallback], currentId: entry.id }

        recordDeletion(library, entry.id, NOW + 1000)
        expect(library.deleted?.[0]?.draft?.revisions?.[0]?.label).toBe('Ready to send')

        const restored = restoreDeleted(library, entry.id, NOW + 2000)
        expect(restored?.data.personal.name).toBe('Current')
        expect(restored?.updated).toBe(NOW + 2000)
        expect(library.deleted).toEqual([])
        expect(library.currentId).toBe(entry.id)
    })
})
