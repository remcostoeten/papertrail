import { persist, replaceState } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { beginSignIn, signOut, wireAccount } from '@/storage/account-sync'
import { canRedo, canUndo, redo, setHistoryListener, undo } from '@/core/history'
import { exportPdf } from '@/pdf/export-pdf'
import { refreshAll } from '@/app/refresh'

type View = 'edit' | 'preview'

export function setView(view: View): void {
  document.body.setAttribute('data-view', view)
  byId('tabEdit').setAttribute('aria-selected', String(view === 'edit'))
  byId('tabPreview').setAttribute('aria-selected', String(view === 'preview'))
}

function closeDrawers(): void {
  ;['drawer', 'libraryDrawer', 'shortcutsDrawer'].forEach(id => {
    byId(id).classList.remove('open')
  })
  ;['customizeBtn', 'libraryBtn'].forEach(id => {
    byId(id).setAttribute('aria-expanded', 'false')
  })
}

function wireDrawer(drawerId: string, btnId: string): void {
  const drawer = byId(drawerId)
  const btn = byId(btnId)

  btn.addEventListener('click', () => {
    const wasOpen = drawer.classList.contains('open')
    closeDrawers()
    if (wasOpen) return
    drawer.classList.add('open')
    btn.setAttribute('aria-expanded', 'true')
  })

  document.addEventListener('click', e => {
    const target = e.target as Node | null
    if (!target) return
    if (drawer.classList.contains('open') && !drawer.contains(target) && !btn.contains(target)) {
      drawer.classList.remove('open')
      btn.setAttribute('aria-expanded', 'false')
    }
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

  byId('printBtn').addEventListener('click', () => window.print())
  byId('pdfBtn').addEventListener('click', () => void exportPdf())
  byId('themeBtn').addEventListener('click', toggleTheme)
  byId('tabEdit').addEventListener('click', () => setView('edit'))
  byId('tabPreview').addEventListener('click', () => setView('preview'))

  byId('undoBtn').addEventListener('click', () => applyHistory(undo()))
  byId('redoBtn').addEventListener('click', () => applyHistory(redo()))
  byId('shortcutsClose').addEventListener('click', closeDrawers)
  byId('signInBtn').addEventListener('click', beginSignIn)
  byId('signOutBtn').addEventListener('click', () => void signOut())

  wireAccount()
  setHistoryListener(syncHistoryButtons)
  syncHistoryButtons()
  wireShortcuts()
  setView('edit')
}
