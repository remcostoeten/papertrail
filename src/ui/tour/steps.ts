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

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Papertrail',
    body: 'A resume you write on the left and see typeset on the right. Nothing leaves this browser unless you sign in. Take sixty seconds and I’ll show you around.',
  },
  {
    id: 'nav',
    title: 'Your sections',
    body: 'Every part of the resume lives here. Click one to jump to it, drag to reorder, and add the ones you need — skills, projects, languages, a table of anything.',
    target: () => optional('sectionNav'),
    place: 'right',
  },
  {
    id: 'editor',
    title: 'Write here',
    body: 'Plain fields, no formatting to fight. Everything you type is saved to this browser as you go — there is no save button to forget.',
    target: () => optional('editor'),
    place: 'right',
  },
  {
    id: 'preview',
    title: 'The page, exactly',
    body: 'This is the real page at real size, updating as you type. Double-click any value on it to edit in place, and watch the badge that tells you when you have spilled onto a second page.',
    target: () => optional('sheet'),
    place: 'left',
    enter: () => {
      if (isNarrow()) byId('tabPreview').click()
    },
    exit: () => {
      if (isNarrow()) byId('tabEdit').click()
    },
  },
  {
    id: 'customize',
    title: 'Make it yours',
    body: 'Six templates, an accent colour, typeface, density, page size and margins. Change one and the page re-typesets underneath you.',
    target: () => optional('drawer'),
    place: 'left',
    enter: () => openDrawer('customizeBtn', 'drawer'),
    exit: () => closeDrawer('customizeBtn', 'drawer'),
  },
  {
    id: 'drafts',
    title: 'One draft per job',
    body: 'Keep a tailored version for every application, import a Word file to start from, or export a draft as text you can paste anywhere.',
    target: () => optional('libraryHead'),
    place: 'bottom',
    enter: () => openDrawer('libraryBtn', 'libraryDrawer'),
    exit: () => closeDrawer('libraryBtn', 'libraryDrawer'),
  },
  {
    id: 'pdf',
    title: 'Then take it with you',
    body: 'Download PDF writes a real tagged PDF — selectable text, the exact fonts you see, readable by a screen reader and by whatever robot reads it first. No print dialog involved.',
    target: () => optional('pdfBtn'),
    place: 'bottom',
  },
  {
    id: 'done',
    title: 'That’s the whole thing',
    body: 'Press <kbd>?</kbd> at any time for the shortcuts, and start the tour again from that panel whenever you like. Go and write something good.',
  },
]
