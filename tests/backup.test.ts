import { describe, expect, it } from 'vitest'
import { createLibraryBackup, parseLibraryBackup } from '@/core/backup'
import { createNamedRevision } from '@/core/recovery'
import { defaultResume } from '@/core/state'
import type { Draft, Library } from '@/core/types'

function library(): Library {
  const draft: Draft = {
    id: 'draft',
    name: 'Resume',
    updated: 1000,
    data: defaultResume(),
    application: {
      company: 'Acme',
      role: 'Engineer',
      url: 'https://example.com/job',
      stage: 'interview',
      appliedAt: '2026-08-20',
      notes: 'Meet the team.',
    },
  }
  createNamedRevision(draft, 'Submitted', 1100)
  return {
    currentId: draft.id,
    drafts: [draft],
    deleted: [{ id: 'old', at: 1200, draft: { ...draft, id: 'old', name: 'Old resume' } }],
  }
}

describe('complete library backups', () => {
  it('round-trips drafts, revisions, and recoverable deletions', () => {
    const source = library()
    const parsed = parseLibraryBackup(createLibraryBackup(source, 2000))
    expect(parsed).toEqual(source)
    expect(parsed).not.toBe(source)
  })

  it('rejects a current-draft export and malformed libraries', () => {
    expect(parseLibraryBackup({ papertrail: 1, data: defaultResume() })).toBeNull()
    expect(
      parseLibraryBackup({ papertrailLibrary: 1, library: { currentId: '', drafts: [] } }),
    ).toBeNull()
  })
})
