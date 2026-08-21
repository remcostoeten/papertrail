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
    title: 'Welcome to Papertrail',
    body: 'Write on the left and see the finished resume on the right. Your drafts, history and job details stay in this browser unless you choose to sync or share them. Take a minute and I’ll show you around.',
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
    title: 'Edit the finished page',
    body: 'This is the real page at real size, updating as you type. Double-click any value to edit it in place, then select text to add bold, italic, underline or a link. The page badge warns you when the content spills over.',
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
    body: 'Choose from six templates, including a parser-first Plain (ATS) layout, then tune the accent, typeface, density, page size and margins. Every change re-typesets the page.',
    target: () => optional('drawer'),
    place: 'left',
    enter: () => openDrawer('customizeBtn', 'drawer'),
    exit: () => closeDrawer('customizeBtn', 'drawer'),
  },
  {
    id: 'drafts',
    title: 'Start from wherever you are',
    body: 'Create a blank draft or choose a starting template. You can also bring in an existing PDF, Word file, Papertrail backup or JSON Resume, then keep a separate version for every job.',
    target: () => optional('libraryHead'),
    place: 'bottom',
    enter: openLibrary,
    exit: closeLibrary,
  },
  {
    id: 'recovery',
    title: 'A trail back to every draft',
    body: 'Papertrail saves ongoing checkpoints. Open History & recovery to name a checkpoint, restore an earlier version, recover a deleted draft, or download a backup of the whole library.',
    target: () => optional('recoveryToggle'),
    place: 'bottom',
    enter: openLibrary,
    exit: closeLibrary,
  },
  {
    id: 'tailor',
    title: 'Track the application, not just the file',
    body: 'Keep the company, role, job link, stage, applied date and notes beside a tailored draft. Paste the job description to compare wording and check common PDF compatibility problems — all locally.',
    target: () => optional('tailorDrawer'),
    place: 'left',
    enter: () => openDrawer('tailorBtn', 'tailorDrawer'),
    exit: () => closeDrawer('tailorBtn', 'tailorDrawer'),
  },
  {
    id: 'pdf',
    title: 'Take it with you',
    body: 'Download PDF writes a real tagged document with selectable text and the exact fonts you see. You can also export Word and JSON formats or publish a read-only link from Drafts.',
    target: () => optional('pdfBtn'),
    place: 'bottom',
  },
  {
    id: 'done',
    title: 'That’s the whole thing',
    body: 'Press <kbd>?</kbd> at any time for the shortcuts, and start the tour again from that panel whenever you like. Go and write something good.',
  },
]
