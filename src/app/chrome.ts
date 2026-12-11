import { persist, replaceState } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { hideTransient, isTransientHidden, showTransient } from '@/ui/dom/motion'
import { signOut, wireAccount } from '@/storage/account-sync'
import { buildStamp } from '@/ui/dom/build-info'
import { canRedo, canUndo, redo, setHistoryListener, undo } from '@/core/history'
import { exportPdf, previewPdf } from '@/pdf/export-pdf'
import { refreshAll, refreshPreview } from '@/app/refresh'
import { startTour } from '@/ui/tour/tour'
import { loadNextExample, newDraft, startImport } from '@/ui/library/render-library'
import { getLocale, onLocaleChange, type Locale } from '@/i18n/locale'
import { switchLocale } from '@/ui/dom/locale-toggle'

type View = 'edit' | 'preview'

type ChromeDocument = Document & {
    __papertrailChromeKeydown?: (event: KeyboardEvent) => void
}

export function setView(view: View): void {
    const previous = document.body.getAttribute('data-view')
    document.body.setAttribute('data-view', view)
    byId('tabEdit').setAttribute('aria-selected', String(view === 'edit'))
    byId('tabPreview').setAttribute('aria-selected', String(view === 'preview'))
    byId('tabEdit').setAttribute('tabindex', view === 'edit' ? '0' : '-1')
    byId('tabPreview').setAttribute('tabindex', view === 'preview' ? '0' : '-1')
    // The stage is display:none in the edit view, so the sheet measured 0px wide and the
    // page guides were never drawn. Measure again now that it has a width.
    if (view === 'preview' && previous !== 'preview') refreshPreview()
}

const menus: [trigger: string, menu: string][] = [
    ['accountBtn', 'accountMenu'],
    ['signInBtn', 'signInMenu'],
    ['newBtn', 'newMenu'],
    ['moreBtn', 'moreMenu']
]

const drawers: [drawer: string, trigger: string][] = [
    ['drawer', 'customizeBtn'],
    ['libraryDrawer', 'libraryBtn']
]

let drawerReturnFocus: HTMLElement | null = null

const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"]'

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(', ')

function focusableIn(container: HTMLElement): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
        element => !element.closest('[hidden]')
    )
}

function closeMenus(): void {
    menus.forEach(([trigger, menu]) => {
        hideTransient(byId(menu))
        byId(trigger).setAttribute('aria-expanded', 'false')
    })
}

function setDrawerState(drawer: HTMLElement, open: boolean): void {
    drawer.classList.toggle('open', open)
    drawer.inert = !open
    drawer.setAttribute('aria-hidden', String(!open))
}

function closeDrawers(restoreFocus = false): void {
    drawers.forEach(([drawer, trigger]) => {
        setDrawerState(byId(drawer), false)
        byId(trigger).setAttribute('aria-expanded', 'false')
    })
    setDrawerState(byId('shortcutsDrawer'), false)
    closeMenus()
    if (restoreFocus && drawerReturnFocus?.isConnected && !drawerReturnFocus.hidden) {
        drawerReturnFocus.focus()
    }
    drawerReturnFocus = null
}

function openDrawer(drawer: HTMLElement, trigger: HTMLElement): void {
    closeDrawers()
    drawerReturnFocus = trigger
    setDrawerState(drawer, true)
    trigger.setAttribute('aria-expanded', 'true')
    queueMicrotask(() => focusableIn(drawer)[0]?.focus())
}

function openShortcuts(trigger: HTMLElement): void {
    closeDrawers()
    drawerReturnFocus = trigger
    const drawer = byId('shortcutsDrawer')
    setDrawerState(drawer, true)
    queueMicrotask(() => focusableIn(drawer)[0]?.focus())
}

function wireMenu(triggerId: string, menuId: string): void {
    const trigger = byId(triggerId)
    const menu = byId(menuId)

    trigger.addEventListener('click', e => {
        e.stopPropagation()
        const open = isTransientHidden(menu)
        closeDrawers()
        if (open) {
            showTransient(menu)
            queueMicrotask(() => menu.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)?.focus())
        }
        trigger.setAttribute('aria-expanded', String(open))
    })

    trigger.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        if (isTransientHidden(menu)) trigger.click()
        const items = [...menu.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)]
        const target = e.key === 'ArrowUp' ? items.at(-1) : items[0]
        queueMicrotask(() => target?.focus())
    })

    menu.addEventListener('keydown', e => {
        // A menu can hold a form (the email sign-in). Arrow keys and Tab belong to the field being
        // typed into, not to the menu, or the menu would close mid-entry.
        if (e.key !== 'Escape' && (e.target as HTMLElement).closest('form')) return
        const items = [...menu.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)]
        const index = items.indexOf(document.activeElement as HTMLElement)
        let target: HTMLElement | undefined
        if (e.key === 'ArrowDown') target = items[(index + 1) % items.length]
        else if (e.key === 'ArrowUp') target = items[(index - 1 + items.length) % items.length]
        else if (e.key === 'Home') target = items[0]
        else if (e.key === 'End') target = items.at(-1)
        else if (e.key === 'Escape') {
            e.preventDefault()
            closeMenus()
            trigger.focus()
            return
        } else if (e.key === 'Tab') {
            closeMenus()
            return
        } else return
        e.preventDefault()
        target?.focus()
    })

    document.addEventListener('click', e => {
        if (!menu.isConnected) return
        const target = e.target as Node | null
        if (isTransientHidden(menu) || !target) return
        if (!menu.contains(target) && !trigger.contains(target)) closeMenus()
    })
}

// The click must not reach the document listeners in wireDrawer: they decided during capture
// that this click landed outside every drawer, so they would close whatever `run` just opened.
function wireMenuAction(itemId: string, run: () => void): void {
    byId(itemId).addEventListener('click', e => {
        e.stopPropagation()
        closeMenus()
        run()
    })
}

function wireDrawer(drawerId: string, btnId: string): void {
    const drawer = byId(drawerId)
    const btn = byId(btnId)
    let startedInside = false

    btn.addEventListener('click', () => {
        const wasOpen = drawer.classList.contains('open')
        if (wasOpen) {
            closeDrawers(true)
            return
        }
        openDrawer(drawer, btn)
    })

    drawer.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            e.preventDefault()
            closeDrawers(true)
            return
        }
        if (e.key !== 'Tab') return
        const elements = focusableIn(drawer)
        if (elements.length === 0) {
            e.preventDefault()
            return
        }
        const first = elements[0]
        const last = elements.at(-1)
        if (!first || !last) return
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault()
            last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault()
            first.focus()
        }
    })

    // Drawer buttons redraw their own list, which detaches the clicked node before the
    // event reaches document. Decide containment during capture, while it is still attached.
    document.addEventListener(
        'click',
        e => {
            const target = e.target as Node | null
            startedInside = !!target && (drawer.contains(target) || btn.contains(target))
        },
        true
    )

    document.addEventListener('click', () => {
        if (!drawer.isConnected) return
        if (startedInside) return
        if (!drawer.classList.contains('open')) return
        setDrawerState(drawer, false)
        btn.setAttribute('aria-expanded', 'false')
        drawerReturnFocus = null
    })
}

function toggleTheme(): void {
    const root = document.documentElement
    const current = root.getAttribute('data-theme')
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const effective = current ?? (systemDark ? 'dark' : 'light')
    root.setAttribute('data-theme', effective === 'dark' ? 'light' : 'dark')
}

function applyHistory(next: ReturnType<typeof undo>): void {
    if (!next) return
    replaceState(next)
    refreshAll()
    persist()
}

function syncHistoryButtons(): void {
    byId<HTMLButtonElement>('undoBtn').disabled = !canUndo()
    byId<HTMLButtonElement>('redoBtn').disabled = !canRedo()
}

function isTyping(target: EventTarget | null): boolean {
    const node = target as HTMLElement | null
    if (!node) return false
    const tag = node.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || node.isContentEditable
}

function wireShortcuts(): void {
    const chromeDocument = document as ChromeDocument
    if (chromeDocument.__papertrailChromeKeydown) {
        document.removeEventListener('keydown', chromeDocument.__papertrailChromeKeydown)
    }

    function handleKeydown(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            closeDrawers(true)
            return
        }

        const meta = e.metaKey || e.ctrlKey
        if (!meta) {
            // A bare `?` opens help, but only when the user is not writing.
            if (e.key === '?' && !isTyping(e.target)) {
                e.preventDefault()
                if (byId('shortcutsDrawer').classList.contains('open')) closeDrawers(true)
                else openShortcuts(e.target as HTMLElement)
            }
            return
        }

        const key = e.key.toLowerCase()
        if (key === 'z') {
            e.preventDefault()
            applyHistory(e.shiftKey ? redo() : undo())
            return
        }
        if (key === 'y') {
            e.preventDefault()
            applyHistory(redo())
            return
        }
        if (key === 's') {
            e.preventDefault()
            void exportPdf()
            return
        }
        if (key === 'k') {
            e.preventDefault()
            byId('customizeBtn').click()
            return
        }
        if (key === 'b' && !isTyping(e.target)) {
            e.preventDefault()
            byId('libraryBtn').click()
        }
    }
    chromeDocument.__papertrailChromeKeydown = handleKeydown
    document.addEventListener('keydown', handleKeydown)
}

const LOCALE_ITEMS: [itemId: string, locale: Locale][] = [
    ['moreLocaleEn', 'en'],
    ['moreLocaleNl', 'nl']
]

function wireLocaleItems(): void {
    function paint(): void {
        LOCALE_ITEMS.forEach(([itemId, locale]) =>
            byId(itemId).setAttribute('aria-checked', String(locale === getLocale()))
        )
    }
    LOCALE_ITEMS.forEach(([itemId, locale]) =>
        wireMenuAction(itemId, () => {
            switchLocale(locale)
            byId('moreBtn').focus()
        })
    )
    paint()
    onLocaleChange(paint)
}

function wireBuildStamp(): void {
    byId('buildStamp').appendChild(buildStamp())
}

export function wireChrome(): void {
    wireDrawer('drawer', 'customizeBtn')
    wireDrawer('libraryDrawer', 'libraryBtn')

    byId('draftSwitcherBtn').addEventListener('click', () => byId('libraryBtn').click())
    byId('printBtn').addEventListener('click', () => window.print())
    byId('pdfBtn').addEventListener('click', () => void exportPdf())
    byId('pdfPreviewBtn').addEventListener('click', () => void previewPdf())
    byId('themeBtn').addEventListener('click', toggleTheme)
    byId('tabEdit').addEventListener('click', () => setView('edit'))
    byId('tabPreview').addEventListener('click', () => setView('preview'))

    byId('undoBtn').addEventListener('click', () => applyHistory(undo()))
    byId('redoBtn').addEventListener('click', () => applyHistory(redo()))
    byId('shortcutsClose').addEventListener('click', () => closeDrawers(true))
    byId('drawerClose').addEventListener('click', () => closeDrawers(true))
    byId('tourBtn').addEventListener('click', () => {
        closeDrawers()
        startTour()
    })
    wireMenuAction('menuLibraryBtn', () => byId('libraryBtn').click())
    wireMenuAction('menuCustomizeBtn', () => byId('customizeBtn').click())
    wireMenuAction('menuThemeBtn', toggleTheme)
    wireMenuAction('menuShortcutsBtn', () => {
        openShortcuts(byId('accountBtn'))
    })
    wireMenuAction('menuTourBtn', () => {
        closeDrawers()
        startTour()
    })
    wireMenuAction('menuBlankBtn', newDraft)
    wireMenuAction('menuExampleBtn', loadNextExample)
    wireMenuAction('menuPdfImportBtn', () => startImport('pdf'))
    wireMenuAction('menuDocxImportBtn', () => startImport('docx'))
    wireMenuAction('menuJsonImportBtn', () => startImport('json'))
    wireMenuAction('menuPasteImportBtn', () => startImport('paste'))
    wireMenuAction('moreCustomizeBtn', () => {
        byId('customizeBtn').click()
        if (drawerReturnFocus) drawerReturnFocus = byId('moreBtn')
    })
    wireMenuAction('moreThemeBtn', () => {
        toggleTheme()
        byId('moreBtn').focus()
    })
    wireMenuAction('morePrintBtn', () => {
        byId('moreBtn').focus()
        window.print()
    })
    wireLocaleItems()
    wireMenuAction('signOutBtn', () => void signOut())
    menus.forEach(([trigger, menu]) => wireMenu(trigger, menu))

    byId('viewTabs').addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        const preview = e.key === 'ArrowRight' || e.key === 'End'
        const tab = byId<HTMLButtonElement>(preview ? 'tabPreview' : 'tabEdit')
        tab.click()
        tab.focus()
    })

    wireBuildStamp()
    wireAccount()
    setHistoryListener(syncHistoryButtons)
    syncHistoryButtons()
    wireShortcuts()
    setView('edit')
}
