import { persist, switchDraft as setCurrentDraft } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { refreshAll } from '@/app/refresh'
import { noop } from '@/shared/noop'
import type { Resume, Uid } from '@/core/types'

let renaming: Uid | null = null
let redraw: () => void = noop

export function renamingId(): Uid | null {
    return renaming
}

export function setRenamingId(id: Uid | null): void {
    renaming = id
}

export function setLibraryRedraw(next: () => void): void {
    redraw = next
}

export function redrawLibrary(): void {
    redraw()
}

export function isOpen(): boolean {
    return byId('libraryDrawer').classList.contains('open')
}

export function closeLibrary(): void {
    const drawer = byId('libraryDrawer')
    drawer.classList.remove('open')
    drawer.inert = true
    drawer.setAttribute('aria-hidden', 'true')
    byId('libraryBtn').setAttribute('aria-expanded', 'false')
}

export function switchDraft(id: Uid): void {
    setCurrentDraft(id)
    refreshAll()
    persist()
}

export function cloneResume(data: Resume): Resume {
    return JSON.parse(JSON.stringify(data)) as Resume
}
