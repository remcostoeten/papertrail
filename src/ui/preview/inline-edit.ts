import { getState, persist } from '@/app/store'
import { byId } from '@/ui/dom/el'
import { refreshEditor, refreshPreview } from '@/app/refresh'
import { isEmptyRich, sanitizeHtml } from '@/shared/sanitize'
import { measureFit } from './measure-fit'
import { type EditTarget, targets } from './editable'
import { formatBarContains, hideFormatBar, showFormatBar, toggleLink } from './format-bar'

let active: HTMLElement | null = null
let restore = ''

function selectAll(node: HTMLElement): void {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(node)
  selection.removeAllRanges()
  selection.addRange(range)
}

type CaretDocument = Document & {
  caretRangeFromPoint?: (x: number, y: number) => Range | null
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
}

/** Drops the caret where the pointer landed, so a long paragraph opens at the clicked word. */
function placeCaret(node: HTMLElement, x: number, y: number): void {
  const selection = window.getSelection()
  if (!selection) return
  const doc = document as CaretDocument
  const range = document.createRange()
  const hit = doc.caretRangeFromPoint?.(x, y)
  const position = hit ? null : doc.caretPositionFromPoint?.(x, y)

  if (hit) {
    range.setStart(hit.startContainer, hit.startOffset)
  } else if (position && node.contains(position.offsetNode)) {
    range.setStart(position.offsetNode, position.offset)
  } else {
    range.selectNodeContents(node)
  }
  range.collapse(!hit && !position)
  selection.removeAllRanges()
  selection.addRange(range)
}

function begin(node: HTMLElement, x: number, y: number): void {
  const target = targets.get(node)
  if (!target || node === active) return
  if (active) commit(active)

  active = node
  restore = node.innerHTML
  const value = target.get()
  if (!target.rich && node.textContent !== value) node.textContent = value

  node.setAttribute('contenteditable', 'true')
  node.setAttribute('spellcheck', 'true')
  node.classList.add('is-editing')
  node.focus()

  if (target.rich) {
    placeCaret(node, x, y)
    showFormatBar(node, { onLeave: () => commit(node) })
  } else {
    selectAll(node)
  }
}

function finish(node: HTMLElement): void {
  active = null
  hideFormatBar()
  node.removeAttribute('contenteditable')
  node.removeAttribute('spellcheck')
  node.classList.remove('is-editing')
  node.blur()
}

function readValue(node: HTMLElement, target: EditTarget): string {
  if (!target.rich) return (node.textContent ?? '').replace(/\s+/g, ' ').trim()
  const cleaned = sanitizeHtml(node.innerHTML)
  return isEmptyRich(cleaned) ? '' : cleaned
}

function commit(node: HTMLElement): void {
  const target = targets.get(node)
  if (!target) return

  const previous = target.get()
  const next = readValue(node, target)
  finish(node)

  if (next === previous) {
    node.innerHTML = restore
    return
  }

  target.set(next)
  persist()
  refreshEditor()

  // The node already shows what was typed, so the sheet only has to be rebuilt when
  // storing the value changed it, emptied it, or when the sheet renders it differently.
  if (target.reflow || !next || target.get() !== next) refreshPreview()
  else measureFit(getState())
}

function cancel(node: HTMLElement): void {
  finish(node)
  node.innerHTML = restore
}

function insertText(text: string, rich: boolean): void {
  const selection = window.getSelection()
  if (!selection?.rangeCount) return

  const range = selection.getRangeAt(0)
  range.deleteContents()

  const fragment = document.createDocumentFragment()
  const lines = rich ? text.split('\n') : [text.replace(/\s+/g, ' ')]
  lines.forEach((line, i) => {
    if (i) fragment.appendChild(document.createElement('br'))
    fragment.appendChild(document.createTextNode(line))
  })

  const last = fragment.lastChild
  range.insertNode(fragment)
  if (last) range.setStartAfter(last)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

/** Turns the preview into a second editing surface: double-click a value to change it in place. */
export function wireInlineEdit(): void {
  const sheet = byId('sheet')

  sheet.addEventListener('dblclick', (e: MouseEvent) => {
    const node = (e.target as HTMLElement | null)?.closest<HTMLElement>('.r-edit')
    if (!node || !sheet.contains(node)) return
    e.preventDefault()
    begin(node, e.clientX, e.clientY)
  })

  sheet.addEventListener('keydown', (e: KeyboardEvent) => {
    const node = active
    if (!node) return
    const rich = targets.get(node)?.rich

    if (e.key === 'Escape') {
      e.preventDefault()
      cancel(node)
    } else if (e.key === 'Enter' && (!rich || e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      commit(node)
    } else if (rich && e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      toggleLink()
    }
  })

  sheet.addEventListener('paste', (e: ClipboardEvent) => {
    const node = active
    if (!node) return
    e.preventDefault()
    insertText(e.clipboardData?.getData('text/plain') ?? '', !!targets.get(node)?.rich)
  })

  sheet.addEventListener('focusout', (e: FocusEvent) => {
    const node = e.target as HTMLElement | null
    if (node !== active || !node) return
    if (formatBarContains(e.relatedTarget as Node | null)) return
    commit(node)
  })
}
