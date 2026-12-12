import { draft as currentDraft, deleteDraft, library } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { uid } from '@/shared/uid'
import { blankResume } from '@/core/state'
import { SAMPLES, sampleIndex } from '@/core/samples'
import { track } from '@/analytics/track'
import type { Draft, Uid } from '@/core/types'
import { t } from '@/i18n/locale'
import { closeLibrary, setRenamingId, switchDraft } from './library-state'

let returnToId: Uid | null = null

function loadSample(index: number): void {
    const sample = SAMPLES[index]
    if (!sample) return
    const entry = currentDraft()

    if (entry.sample) {
        entry.name = sample.label
        entry.sample = sample.key
        entry.data = sample.build()
        switchDraft(entry.id)
        return
    }

    returnToId = entry.id
    const created: Draft = {
        id: uid(),
        name: sample.label,
        updated: Date.now(),
        data: sample.build(),
        sample: sample.key
    }
    library.drafts.push(created)
    switchDraft(created.id)
}

export function cycleSample(): void {
    const current = sampleIndex(currentDraft().sample)
    loadSample((current + 1) % SAMPLES.length)
    track('draft.example')
}

export function clearSample(): void {
    const entry = currentDraft()
    if (!entry.sample) return
    deleteDraft(entry.id)

    const back = library.drafts.find(candidate => candidate.id === returnToId) ?? library.drafts[0]
    returnToId = null
    if (back) {
        switchDraft(back.id)
        return
    }

    createDraft(false)
}

export function syncExampleControls(): void {
    const button = byId('exampleBtn')
    const index = sampleIndex(currentDraft().sample)
    const next = SAMPLES[(index + 1) % SAMPLES.length]
    button.textContent = index === -1 ? t('library.example') : t('library.nextExample')
    if (next) button.dataset.tip = next.blurb
    byId('clearExampleBtn').hidden = index === -1
}

export function createDraft(rename: boolean): void {
    const created: Draft = {
        id: uid(),
        name: 'Untitled draft',
        updated: Date.now(),
        data: blankResume()
    }
    library.drafts.push(created)
    if (rename) setRenamingId(created.id)
    switchDraft(created.id)
    track('draft.new')
}

/** A blank draft, straight into the editor — the app bar's entry point. */
export function newDraft(): void {
    closeLibrary()
    createDraft(false)
}

export function loadNextExample(): void {
    closeLibrary()
    cycleSample()
}

/** `/app?example`, the landing page's "See an example": opens a sample draft, then drops the flag. */
export function claimExampleRequest(): boolean {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('example')) return false
    url.searchParams.delete('example')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    cycleSample()
    return true
}
