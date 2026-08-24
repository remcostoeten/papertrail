import type { Resume } from '@/core/types'

/**
 * Undo/redo over whole-resume snapshots. The editors mutate the live resume in place,
 * so diffing is not worth it at this size — a serialized copy per settled edit is
 * cheap and cannot drift from what the user sees.
 */
const LIMIT = 60
const COALESCE_MS = 600

const past: string[] = []
const future: string[] = []

let current = ''
let lastStamp = 0
let onChange: () => void = noopListener

function noopListener(): void {
    /* replaced by the app once the UI is wired */
}

function snapshot(state: Resume): string {
    return JSON.stringify(state)
}

export function setHistoryListener(listener: () => void): void {
    onChange = listener
}

/** Seeds the baseline so the first edit has something to go back to. */
export function primeHistory(state: Resume): void {
    past.length = 0
    future.length = 0
    current = snapshot(state)
    lastStamp = 0
    onChange()
}

/**
 * Records a settled edit. Consecutive edits inside the coalesce window replace the
 * pending snapshot rather than stacking, so undo steps over words, not keystrokes.
 */
export function recordHistory(state: Resume, now = Date.now()): void {
    const next = snapshot(state)
    if (next === current) return

    const coalesce = now - lastStamp < COALESCE_MS && past.length > 0
    if (!coalesce) {
        past.push(current)
        if (past.length > LIMIT) past.shift()
    }
    current = next
    lastStamp = now
    future.length = 0
    onChange()
}

export function canUndo(): boolean {
    return past.length > 0
}

export function canRedo(): boolean {
    return future.length > 0
}

export function undo(): Resume | null {
    const previous = past.pop()
    if (previous === undefined) return null
    future.push(current)
    current = previous
    lastStamp = 0
    onChange()
    return JSON.parse(previous) as Resume
}

export function redo(): Resume | null {
    const next = future.pop()
    if (next === undefined) return null
    past.push(current)
    current = next
    lastStamp = 0
    onChange()
    return JSON.parse(next) as Resume
}
