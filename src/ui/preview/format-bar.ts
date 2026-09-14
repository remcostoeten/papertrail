import { el } from '@/ui/dom/el'
import { safeHref } from '@/shared/sanitize'
import { onLocaleChange, t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'

type FormatBarHooks = {
    /** Called when focus leaves both the host and the bar, so the edit can be committed. */
    onLeave(): void
}

type FormatCommand = {
    label: MessageKey
    html: string
    command: string
}

const COMMANDS: FormatCommand[] = [
    { label: 'editor.rich.bold', html: 'B', command: 'bold' },
    { label: 'editor.rich.italic', html: '<i>I</i>', command: 'italic' },
    { label: 'editor.rich.underline', html: '<u>U</u>', command: 'underline' }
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

function linkRowOpen(): boolean {
    return !!linkRow && linkRow.style.display !== 'none'
}

function closeLinkRow(): void {
    if (linkRow) linkRow.style.display = 'none'
    savedRange = null
}

/** Writes the URL as its own text and selects it, so a bare caret still gets a link. */
function insertLinkText(text: string): void {
    const selection = window.getSelection()
    if (!selection?.rangeCount) return
    const range = selection.getRangeAt(0)
    const node = document.createTextNode(text)
    range.insertNode(node)
    range.selectNode(node)
    selection.removeAllRanges()
    selection.addRange(range)
}

function applyLink(): void {
    const url = safeHref(linkInput?.value ?? '')
    if (!host || !savedRange) {
        closeLinkRow()
        return
    }
    const collapsed = savedRange.collapsed
    host.focus()
    restoreRange()
    closeLinkRow()
    if (!url) return
    if (collapsed) insertLinkText(url)
    run('createLink', url)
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
    const live = selection?.rangeCount ? selection.getRangeAt(0) : null
    const range = live && !live.collapsed ? live : (selectedRange ?? live)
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
        onkeydown: (e: KeyboardEvent) => {
            if (e.key === 'Enter') {
                e.preventDefault()
                applyLink()
            } else if (e.key === 'Escape') {
                e.preventDefault()
                closeLinkRow()
                host?.focus()
            }
        }
    })
    linkInput = input

    linkRow = el('div', { class: 'link-row' }, [
        input,
        el('button', { type: 'button', class: 'btn small', onclick: applyLink }),
        el('button', {
            type: 'button',
            class: 'btn small ghost',
            onclick: () => {
                closeLinkRow()
                host?.focus()
            }
        })
    ])
    const [addLink, cancel] = Array.from(linkRow.querySelectorAll('button'))
    linkRow.style.display = 'none'

    const tips: [HTMLButtonElement, MessageKey][] = []

    function button(label: MessageKey, html: string, onclick: () => void): HTMLButtonElement {
        const btn = el('button', {
            type: 'button',
            html,
            onmousedown: (e: Event) => e.preventDefault(),
            onclick
        })
        tips.push([btn, label])
        return btn
    }

    const node = el('div', { class: 'format-bar', role: 'toolbar' }, [
        el('div', { class: 'format-bar-row rich-toolbar' }, [
            ...COMMANDS.map(cmd => button(cmd.label, cmd.html, () => run(cmd.command))),
            button('editor.rich.linkShortcut', '&#128279;', toggleLink),
            button('editor.rich.clear', '&#10005;', () => run('removeFormat'))
        ]),
        linkRow
    ])
    node.hidden = true

    function label(): void {
        node.setAttribute('aria-label', t('editor.rich.formatting'))
        input.setAttribute('aria-label', t('editor.rich.linkUrl'))
        if (addLink) addLink.textContent = t('editor.rich.addLink')
        if (cancel) cancel.textContent = t('editor.rich.cancel')
        tips.forEach(([tip, key]) => {
            tip.setAttribute('data-tip', t(key))
            tip.setAttribute('aria-label', t(key))
        })
    }
    label()
    onLocaleChange(label)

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
    if (selection && !selection.isCollapsed) selectedRange = selection.getRangeAt(0).cloneRange()

    // Focusing the URL field moves the selection out of the host, so while the row is open the
    // bar stays pinned to the range it was opened on rather than following the selection away.
    const pinned = linkRowOpen() ? savedRange : null
    const live =
        selection && (!selection.isCollapsed || anchorOf(selection))
            ? selection.getRangeAt(0)
            : null
    const range = pinned ?? live
    if (!range) {
        bar.hidden = true
        return
    }

    bar.hidden = false
    const rect = range.getBoundingClientRect()
    const box = bar.getBoundingClientRect()
    const width = window.innerWidth
    const left = Math.min(
        Math.max(GAP, rect.left + rect.width / 2 - box.width / 2),
        width - box.width - GAP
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
