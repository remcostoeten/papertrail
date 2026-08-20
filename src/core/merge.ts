import type { Draft, Library, Tombstone, Uid } from '@/core/types'

/** A deletion older than this is dropped: every device has long since seen it. */
export const TOMBSTONE_TTL = 90 * 24 * 60 * 60 * 1000

export function tombstonesOf(library: Library): Tombstone[] {
  return library.deleted ?? []
}

function latestTombstones(...lists: Tombstone[][]): Map<Uid, number> {
  const latest = new Map<Uid, number>()
  lists.forEach(list => {
    list.forEach(stone => {
      const seen = latest.get(stone.id)
      if (seen === undefined || stone.at > seen) latest.set(stone.id, stone.at)
    })
  })
  return latest
}

export function pruneTombstones(stones: Tombstone[], now: number): Tombstone[] {
  return stones.filter(stone => now - stone.at < TOMBSTONE_TTL)
}

export function recordDeletion(library: Library, id: Uid, now: number): void {
  const stones = tombstonesOf(library).filter(stone => stone.id !== id)
  stones.push({ id, at: now })
  library.deleted = pruneTombstones(stones, now)
  library.drafts = library.drafts.filter(entry => entry.id !== id)
}

/**
 * Last write wins per draft, with deletions as their own timestamped write: an edit made
 * after a delete brings the draft back, an older copy arriving from another device does not.
 */
export function mergeLibraries(local: Library, remote: Library, now: number): Library {
  const graves = latestTombstones(tombstonesOf(local), tombstonesOf(remote))
  const drafts = new Map<Uid, Draft>()

  function consider(entry: Draft): void {
    const buried = graves.get(entry.id)
    if (buried !== undefined && buried >= entry.updated) return
    const seen = drafts.get(entry.id)
    if (!seen || entry.updated > seen.updated) drafts.set(entry.id, entry)
  }

  local.drafts.forEach(entry => consider(entry))
  remote.drafts.forEach(entry => consider(entry))

  const merged = [...drafts.values()]
  const deleted = pruneTombstones(
    [...graves].map(([id, at]) => ({ id, at })),
    now,
  )
  const currentId = drafts.has(local.currentId) ? local.currentId : remote.currentId

  return {
    drafts: merged,
    currentId: drafts.has(currentId) ? currentId : (merged[0]?.id ?? ''),
    deleted,
  }
}
