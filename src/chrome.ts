import { byId } from '@/dom/el'
import { exportPdf } from '@/pdf/export-pdf'

type View = 'edit' | 'preview'

export function setView(view: View): void {
  document.body.setAttribute('data-view', view)
  byId('tabEdit').setAttribute('aria-selected', String(view === 'edit'))
  byId('tabPreview').setAttribute('aria-selected', String(view === 'preview'))
}

function wireDrawer(drawerId: string, btnId: string, otherId: string): void {
  const drawer = byId(drawerId)
  const btn = byId(btnId)

  btn.addEventListener('click', () => {
    byId(otherId).classList.remove('open')
    const open = drawer.classList.toggle('open')
    btn.setAttribute('aria-expanded', String(open))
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

export function wireChrome(): void {
  wireDrawer('drawer', 'customizeBtn', 'libraryDrawer')
  wireDrawer('libraryDrawer', 'libraryBtn', 'drawer')

  byId('printBtn').addEventListener('click', () => window.print())
  byId('pdfBtn').addEventListener('click', () => void exportPdf())
  byId('themeBtn').addEventListener('click', toggleTheme)
  byId('tabEdit').addEventListener('click', () => setView('edit'))
  byId('tabPreview').addEventListener('click', () => setView('preview'))

  setView('edit')
}
