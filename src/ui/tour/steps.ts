import { byId } from '@/ui/dom/el'
import type { TourStep } from './tour'

function optional(id: string): HTMLElement | null {
    return document.getElementById(id)
}

function isNarrow(): boolean {
    return window.matchMedia('(max-width: 900px)').matches
}

function openDrawer(btnId: string, drawerId: string): void {
    if (!byId(drawerId).classList.contains('open')) byId(btnId).click()
}

function closeDrawer(btnId: string, drawerId: string): void {
    if (byId(drawerId).classList.contains('open')) byId(btnId).click()
}

function openLibrary(): void {
    openDrawer('libraryBtn', 'libraryDrawer')
}

function closeLibrary(): void {
    closeDrawer('libraryBtn', 'libraryDrawer')
}

export const TOUR_STEPS: TourStep[] = [
    {
        id: 'welcome',
        title: 'tour.welcome.title',
        body: 'tour.welcome.body'
    },
    {
        id: 'nav',
        title: 'tour.nav.title',
        body: 'tour.nav.body',
        target: () => optional('sectionNav'),
        place: 'right'
    },
    {
        id: 'editor',
        title: 'tour.editor.title',
        body: 'tour.editor.body',
        target: () => optional('editor'),
        place: 'right'
    },
    {
        id: 'preview',
        title: 'tour.preview.title',
        body: 'tour.preview.body',
        target: () => optional('sheet'),
        place: 'left',
        enter: () => {
            if (isNarrow()) byId('tabPreview').click()
        },
        exit: () => {
            if (isNarrow()) byId('tabEdit').click()
        }
    },
    {
        id: 'customize',
        title: 'tour.customize.title',
        body: 'tour.customize.body',
        target: () => optional('drawer'),
        place: 'left',
        enter: () => openDrawer('customizeBtn', 'drawer'),
        exit: () => closeDrawer('customizeBtn', 'drawer')
    },
    {
        id: 'drafts',
        title: 'tour.drafts.title',
        body: 'tour.drafts.body',
        target: () => optional('libraryHead'),
        place: 'bottom',
        enter: openLibrary,
        exit: closeLibrary
    },
    {
        id: 'recovery',
        title: 'tour.recovery.title',
        body: 'tour.recovery.body',
        target: () => optional('recoveryToggle'),
        place: 'bottom',
        enter: openLibrary,
        exit: closeLibrary
    },
    {
        id: 'pdf',
        title: 'tour.pdf.title',
        body: 'tour.pdf.body',
        target: () => optional('pdfBtn'),
        place: 'bottom'
    },
    {
        id: 'done',
        title: 'tour.done.title',
        body: 'tour.done.body'
    }
]
