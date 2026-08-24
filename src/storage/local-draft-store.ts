import { LIB_KEY, OLD_KEY } from '@/core/constants'
import { noop } from '@/shared/noop'
import { uid } from '@/shared/uid'
import type { Draft, Library, Resume, Uid } from '@/core/types'
import { defaultResume, migrate } from '@/core/state'
import type { DraftStore } from './draft-store'

function freshLibrary(): Library {
    const draft: Draft = {
        id: uid(),
        name: 'My resume',
        updated: Date.now(),
        data: defaultResume()
    }
    return { drafts: [draft], currentId: draft.id }
}

function readLegacy(): Library | null {
    const old = localStorage.getItem(OLD_KEY)
    if (!old) return null
    const data = JSON.parse(old) as Resume | null
    if (!data?.personal) return null
    const draft: Draft = { id: uid(), name: 'My resume', updated: Date.now(), data: migrate(data) }
    return { drafts: [draft], currentId: draft.id }
}

export class LocalDraftStore implements DraftStore {
    private library: Library = freshLibrary()

    load(): Library {
        try {
            const raw = localStorage.getItem(LIB_KEY)
            if (raw) {
                const lib = JSON.parse(raw) as Library | null
                if (lib?.drafts?.length) {
                    this.library = lib
                    return lib
                }
            }
            const legacy = readLegacy()
            if (legacy) {
                this.library = legacy
                return legacy
            }
        } catch {
            noop()
        }
        this.library = freshLibrary()
        return this.library
    }

    save(library: Library): void {
        this.library = library
        localStorage.setItem(LIB_KEY, JSON.stringify(library))
    }

    get(id: Uid): Draft | undefined {
        return this.library.drafts.find(d => d.id === id)
    }

    put(draft: Draft): void {
        const index = this.library.drafts.findIndex(d => d.id === draft.id)
        if (index === -1) this.library.drafts.push(draft)
        else this.library.drafts[index] = draft
        this.save(this.library)
    }

    remove(id: Uid): void {
        this.library.drafts = this.library.drafts.filter(d => d.id !== id)
        this.save(this.library)
    }
}
