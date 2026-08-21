import { persist, replaceState } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { hideTransient, isTransientHidden, showTransient } from '@/ui/dom/motion'
import { signOut, wireAccount } from '@/storage/account-sync'
import { canRedo, canUndo, redo, setHistoryListener, undo } from '@/core/history'
import { exportPdf } from '@/pdf/export-pdf'
import { refreshAll, refreshPreview } from '@/app/refresh'
import { startTour } from '@/ui/tour/tour'
import { loadNextExample, newDraft, startImport } from '@/ui/library/render-library'

type View = 'edit' | 'preview'

export function setView(view: View): void {
  const previous = document.body.getAttribute('data-view')
  document.body.setAttribute('data-view', view)
  byId('tabEdit').setAttribute('aria-selected', String(view === 'edit'))
  byId('tabPreview').setAttribute('aria-selected', String(view === 'preview'))
  // The stage is display:none in the edit view, so the sheet measured 0px wide and the
  // page guides were never drawn. Measure again now that it has a width.
  if (view === 'preview' && previous !== 'preview') refreshPreview()
}

const menus: [trigger: string, menu: string][] = [
  ['accountBtn', 'accountMenu'],
  ['signInBtn', 'signInMenu'],
  ['newBtn', 'newMenu'],
]

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function focusableIn(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    element => !element.closest('[hidden]'),
  )
}

function closeMenus(): void {
  menus.forEach(([trigger, menu]) => {
    hideTransient(byId(menu))
    byId(trigger).setAttribute('aria-expanded', 'false')
  })
}

function closeDrawers(): void {
  ;['drawer', 'libraryDrawer', 'shortcutsDrawer', 'tailorDrawer'].forEach(id => {
    byId(id).classList.remove('open')
  })
  ;['customizeBtn', 'libraryBtn', 'tailorBtn'].forEach(id => {
    byId(id).setAttribute('aria-expanded', 'false')
  })
  closeMenus()
}

function wireMenu(triggerId: string, menuId: string): void {
  const trigger = byId(triggerId)
  const menu = byId(menuId)

  trigger.addEventListener('click', e => {
    e.stopPropagation()
    const open = isTransientHidden(menu)
    closeDrawers()
    if (open) showTransient(menu)
    trigger.setAttribute('aria-expanded', String(open))
  })

  document.addEventListener('click', e => {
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
    closeDrawers()
    if (wasOpen) return
    drawer.classList.add('open')
    btn.setAttribute('aria-expanded', 'true')
    queueMicrotask(() => focusableIn(drawer)[0]?.focus())
  })

  drawer.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault()
      drawer.classList.remove('open')
      btn.setAttribute('aria-expanded', 'false')
      btn.focus()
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
    true,
  )

  document.addEventListener('click', () => {
    if (startedInside) return
    if (!drawer.classList.contains('open')) return
    drawer.classList.remove('open')
    btn.setAttribute('aria-expanded', 'false')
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
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeDrawers()
      return
    }

    const meta = e.metaKey || e.ctrlKey
    if (!meta) {
      // A bare `?` opens help, but only when the user is not writing.
      if (e.key === '?' && !isTyping(e.target)) {
        e.preventDefault()
        byId('shortcutsDrawer').classList.toggle('open')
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
  })
}

export function wireChrome(): void {
  wireDrawer('drawer', 'customizeBtn')
  wireDrawer('libraryDrawer', 'libraryBtn')
  wireDrawer('tailorDrawer', 'tailorBtn')

  byId('draftSwitcherBtn').addEventListener('click', () => byId('libraryBtn').click())
  byId('printBtn').addEventListener('click', () => window.print())
  byId('pdfBtn').addEventListener('click', () => void exportPdf())
  byId('themeBtn').addEventListener('click', toggleTheme)
  byId('tabEdit').addEventListener('click', () => setView('edit'))
  byId('tabPreview').addEventListener('click', () => setView('preview'))

  byId('undoBtn').addEventListener('click', () => applyHistory(undo()))
  byId('redoBtn').addEventListener('click', () => applyHistory(redo()))
  byId('shortcutsClose').addEventListener('click', closeDrawers)
  byId('tourBtn').addEventListener('click', () => {
    closeDrawers()
    startTour()
  })
  wireMenuAction('menuLibraryBtn', () => byId('libraryBtn').click())
  wireMenuAction('menuTailorBtn', () => byId('tailorBtn').click())
  wireMenuAction('menuCustomizeBtn', () => byId('customizeBtn').click())
  wireMenuAction('menuThemeBtn', toggleTheme)
  wireMenuAction('menuShortcutsBtn', () => {
    closeDrawers()
    byId('shortcutsDrawer').classList.add('open')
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
  wireMenuAction('signOutBtn', () => void signOut())
  menus.forEach(([trigger, menu]) => wireMenu(trigger, menu))

  wireAccount()
  setHistoryListener(syncHistoryButtons)
  syncHistoryButtons()
  wireShortcuts()
  setView('edit')
}
