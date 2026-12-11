import { type Env } from './env'

type LibraryDraft = {
    id: string
    name: string
    updated: number
    data: unknown
    revisions?: Revision[]
}

type Revision = {
    id: string
    at: number
    data: unknown
    label?: string
}

type Tombstone = {
    id: string
    at: number
    draft?: LibraryDraft
}

type Library = {
    currentId: string
    drafts: LibraryDraft[]
    deleted?: Tombstone[]
}

export type DraftRow = {
    data: string
    deleted_at: number | null
    id: string
    name: string
    updated_at: number
    revisions: string | null
    deleted_draft: string | null
}

const tombstoneLifetime = 90 * 24 * 60 * 60 * 1000

function isRevisions(value: unknown): value is Revision[] {
    if (value === undefined) return true
    if (!Array.isArray(value) || value.length > 30) return false
    return value.every(revision => {
        const entry = revision as Revision
        return (
            typeof entry?.id === 'string' &&
            typeof entry.at === 'number' &&
            Number.isFinite(entry.at) &&
            entry.data !== null &&
            typeof entry.data === 'object' &&
            (entry.label === undefined || typeof entry.label === 'string')
        )
    })
}

function isLibraryDraft(value: unknown): value is LibraryDraft {
    const draft = value as LibraryDraft
    return (
        typeof draft?.id === 'string' &&
        typeof draft.name === 'string' &&
        typeof draft.updated === 'number' &&
        Number.isFinite(draft.updated) &&
        draft.data !== null &&
        typeof draft.data === 'object' &&
        isRevisions(draft.revisions)
    )
}

function isTombstones(value: unknown): value is Tombstone[] {
    if (value === undefined) return true
    if (!Array.isArray(value)) return false
    return value.every(stone => {
        const tombstone = stone as Tombstone
        return (
            typeof tombstone?.id === 'string' &&
            typeof tombstone.at === 'number' &&
            Number.isFinite(tombstone.at) &&
            (tombstone.draft === undefined || isLibraryDraft(tombstone.draft))
        )
    })
}

function isLibrary(value: unknown): value is Library {
    if (!value || typeof value !== 'object') return false
    const library = value as Library
    if (typeof library.currentId !== 'string' || !Array.isArray(library.drafts)) return false
    if (!isTombstones(library.deleted)) return false
    return library.drafts.every(isLibraryDraft)
}

export function libraryFromPayload(value: unknown): Library | null {
    if (!value || typeof value !== 'object') return null
    const library = (value as { library?: unknown }).library
    return isLibrary(library) ? library : null
}

export async function readLibrary(userId: string, env: Env): Promise<Library> {
    const [draftResult, state] = await env.DB.batch([
        env.DB.prepare(
            `SELECT id, name, updated_at, data, deleted_at, revisions, deleted_draft
         FROM drafts WHERE user_id = ?`
        ).bind(userId),
        env.DB.prepare('SELECT current_draft_id FROM library_state WHERE user_id = ?').bind(userId)
    ])
    const rows = (draftResult?.results ?? []) as DraftRow[]
    const current = state?.results[0] as { current_draft_id?: string } | undefined
    const live = rows.filter(row => row.deleted_at === null)
    return {
        currentId: current?.current_draft_id ?? '',
        drafts: live.map(row => ({
            id: row.id,
            name: row.name,
            updated: row.updated_at,
            data: JSON.parse(row.data) as unknown,
            revisions: row.revisions ? (JSON.parse(row.revisions) as Revision[]) : undefined
        })),
        deleted: rows
            .filter(row => row.deleted_at !== null)
            .map(row => ({
                id: row.id,
                at: row.deleted_at as number,
                draft: row.deleted_draft
                    ? (JSON.parse(row.deleted_draft) as LibraryDraft)
                    : undefined
            }))
    }
}

/**
 * Drafts are never removed by absence: a client only ever knows about its own library, so
 * a missing id means "not on this device", not "deleted". Only an explicit tombstone deletes.
 */
export async function saveLibrary(userId: string, library: Library, env: Env): Promise<void> {
    const now = Date.now()
    const graves = new Map<string, Tombstone>()
    ;(library.deleted ?? []).forEach(stone => {
        const seen = graves.get(stone.id)
        if (!seen || stone.at > seen.at || (stone.at === seen.at && stone.draft && !seen.draft)) {
            graves.set(stone.id, stone)
        }
    })

    const statements: D1PreparedStatement[] = []
    library.drafts.forEach(draft => {
        const buried = graves.get(draft.id)
        if (buried && buried.at >= draft.updated) return
        statements.push(
            env.DB.prepare(
                `INSERT INTO drafts (
           user_id, id, name, updated_at, data, deleted_at, revisions, deleted_draft
         ) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             updated_at = excluded.updated_at,
             data = excluded.data,
             deleted_at = NULL,
             revisions = excluded.revisions,
             deleted_draft = NULL
           WHERE excluded.updated_at >= drafts.updated_at`
            ).bind(
                userId,
                draft.id,
                draft.name,
                draft.updated,
                JSON.stringify(draft.data),
                draft.revisions ? JSON.stringify(draft.revisions) : null
            )
        )
    })

    graves.forEach((stone, id) => {
        if (now - stone.at >= tombstoneLifetime) return
        statements.push(
            env.DB.prepare(
                `INSERT INTO drafts (user_id, id, name, updated_at, data, deleted_at, deleted_draft)
           VALUES (?, ?, '', ?, '{}', ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = '',
             data = '{}',
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at,
             deleted_draft = excluded.deleted_draft
           WHERE excluded.deleted_at >= drafts.updated_at`
            ).bind(userId, id, stone.at, stone.at, stone.draft ? JSON.stringify(stone.draft) : null)
        )
    })

    // A dangling pointer is harmless: the client falls back to its first draft when it cannot
    // resolve this id, so it stays a hint rather than something worth guarding here.
    statements.push(
        env.DB.prepare(
            `INSERT INTO library_state (user_id, current_draft_id) VALUES (?, ?)
         ON CONFLICT(user_id) DO UPDATE SET current_draft_id = excluded.current_draft_id`
        ).bind(userId, library.currentId),
        env.DB.prepare('DELETE FROM drafts WHERE user_id = ? AND deleted_at < ?').bind(
            userId,
            now - tombstoneLifetime
        )
    )
    await env.DB.batch(statements)
}
