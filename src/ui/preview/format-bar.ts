import { el } from '@/ui/dom/el'
import { safeHref } from '@/shared/sanitize'

type FormatBarHooks = {
  /** Called when focus leaves both the host and the bar, so the edit can be committed. */
  onLeave(): void
}

type FormatCommand = {
  label: string
  html: string
  command: string
}

const COMMANDS: FormatCommand[] = [
  { label: 'Bold (Ctrl+B)', html: 'B', command: 'bold' },
  { label: 'Italic (Ctrl+I)', html: '<i>I</i>', command: 'italic' },
  { label: 'Underline (Ctrl+U)', html: '<u>U</u>', command: 'underline' },
]

const GAP = 8

let bar: HTMLDivElement | null = null
let linkRow: HTMLDivElement | null = null
let linkInput: HTMLInputElement | null = null
let host: HTMLElement | null = null
let hooks: FormatBarHooks | null = null
let savedRange: Range | null = null
let selectedRange: Range | null = null

function selectionInHost(): Selection | null {
  const selection = window.getSelection()
  if (!host || !selection?.rangeCount || !selection.anchorNode) return null
  return host.contains(selection.anchorNode) ? selection : null
}

function restoreRange(): void {
  const selection = window.getSelection()
  if (!selection || !savedRange) return
  selection.removeAllRanges()
  selection.addRange(savedRange)
}

function run(command: string, arg?: string): void {
  if (!host) return
  host.focus()
  document.execCommand(command, false, arg)
  place()
}

function closeLinkRow(): void {
  if (linkRow) linkRow.style.display = 'none'
  savedRange = null
}

function applyLink(): void {
  const url = safeHref(linkInput?.value ?? '')
  if (!host || !savedRange) {
    closeLinkRow()
    return
  }
  host.focus()
  restoreRange()
  closeLinkRow()
  if (url) run('createLink', url)
}

function anchorOf(selection: Selection): Element | null {
  const node = selection.anchorNode
  if (!node) return null
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  return element?.closest('a') ?? null
}

/** Links the selection, or unlinks when the caret already sits inside a link. */
export function toggleLink(): void {
  const selection = selectionInHost()
  if (!linkRow || !linkInput) return
  if (selection && anchorOf(selection)) {
    run('unlink')
    return
  }
  const range = selection && !selection.isCollapsed ? selection.getRangeAt(0) : selectedRange
  if (!range) return
  savedRange = range.cloneRange()
  linkInput.value = ''
  linkRow.style.display = 'flex'
  place()
  linkInput.focus()
}

function build(): HTMLDivElement {
  const input = el('input', {
    type: 'url',
    placeholder: 'https://example.com',
    'aria-label': 'Link URL',
    onkeydown: (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        applyLink()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        closeLinkRow()
        host?.focus()
      }
    },
  })
  linkInput = input

  linkRow = el('div', { class: 'link-row' }, [
    input,
    el('button', { type: 'button', class: 'btn small', text: 'Add link', onclick: applyLink }),
    el('button', {
      type: 'button',
      class: 'btn small ghost',
      text: 'Cancel',
      onclick: () => {
        closeLinkRow()
        host?.focus()
      },
    }),
  ])
  linkRow.style.display = 'none'

  function button(label: string, html: string, onclick: () => void): HTMLButtonElement {
    return el('button', {
      type: 'button',
      'data-tip': label,
      'aria-label': label,
      html,
      onmousedown: (e: Event) => e.preventDefault(),
      onclick,
    })
  }

  const node = el(
    'div',
    { class: 'format-bar', role: 'toolbar', 'aria-label': 'Text formatting' },
    [
      el('div', { class: 'format-bar-row rich-toolbar' }, [
        ...COMMANDS.map(cmd => button(cmd.label, cmd.html, () => run(cmd.command))),
        button('Link selected text (Ctrl+K)', '&#128279;', toggleLink),
        button('Clear formatting', '&#10005;', () => run('removeFormat')),
      ]),
      linkRow,
    ],
  )
  node.hidden = true

  node.addEventListener('focusout', (e: FocusEvent) => {
    const next = e.relatedTarget as Node | null
    if (next && (node.contains(next) || host?.contains(next))) return
    hooks?.onLeave()
  })

  document.body.appendChild(node)
  return node
}

function place(): void {
  if (!bar || !host) return
  const selection = selectionInHost()
  const linkOpen = linkRow?.style.display !== 'none'
  if (selection && !selection.isCollapsed) selectedRange = selection.getRangeAt(0).cloneRange()
  if (!selection || (selection.isCollapsed && !linkOpen && !anchorOf(selection))) {
    bar.hidden = true
    return
  }

  bar.hidden = false
  const rect =
    savedRange?.getBoundingClientRect() ?? selection.getRangeAt(0).getBoundingClientRect()
  const box = bar.getBoundingClientRect()
  const width = window.innerWidth
  const left = Math.min(
    Math.max(GAP, rect.left + rect.width / 2 - box.width / 2),
    width - box.width - GAP,
  )
  const above = rect.top - box.height - GAP
  const top = above >= GAP ? above : rect.bottom + GAP
  bar.style.left = `${Math.round(left)}px`
  bar.style.top = `${Math.round(top)}px`
  bar.dataset.side = above >= GAP ? 'top' : 'bottom'
}

function onSelectionChange(): void {
  place()
}

/** True when the node lives inside the bar, so focus moving there must not end the edit. */
export function formatBarContains(node: Node | null): boolean {
  return !!node && !!bar && bar.contains(node)
}

/** Follows the selection inside `node` with a floating bold / italic / underline / link bar. */
export function showFormatBar(node: HTMLElement, next: FormatBarHooks): void {
  bar ??= build()
  host = node
  hooks = next
  selectedRange = null
  closeLinkRow()
  document.addEventListener('selectionchange', onSelectionChange)
  window.addEventListener('scroll', place, true)
  window.addEventListener('resize', place)
  place()
}

export function hideFormatBar(): void {
  document.removeEventListener('selectionchange', onSelectionChange)
  window.removeEventListener('scroll', place, true)
  window.removeEventListener('resize', place)
  closeLinkRow()
  selectedRange = null
  if (bar) bar.hidden = true
  host = null
  hooks = null
}
