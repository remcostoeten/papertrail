import { getState, persist } from '@/app/store'
import { byId, el } from '@/ui/dom/el'
import { setPhotoFromFile } from '@/ui/editor/fields'
import { refreshEditor, refreshPreview } from '@/app/refresh'
import { t } from '@/i18n/locale'
import { isEmptyRich, sanitizeHtml, sanitizeInline, toInlineHtml } from '@/shared/sanitize'
import { measureFit } from './measure-fit'
import { type EditTarget, targets } from './editable'
import { formatBarContains, hideFormatBar, showFormatBar, toggleLink } from './format-bar'

let active: HTMLElement | null = null
let restore = ''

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

    const inside =
        (hit && node.contains(hit.startContainer)) ||
        (position && node.contains(position.offsetNode))
    if (hit && inside) {
        range.setStart(hit.startContainer, hit.startOffset)
    } else if (position && inside) {
        range.setStart(position.offsetNode, position.offset)
    } else {
        range.selectNodeContents(node)
    }
    range.collapse(!inside)
    selection.removeAllRanges()
    selection.addRange(range)
}

function begin(node: HTMLElement, x: number, y: number): void {
    const target = targets.get(node)
    if (!target || node === active) return
    if (active) commit(active)

    active = node
    restore = node.innerHTML
    if (!target.rich) {
        const html = toInlineHtml(target.get())
        if (node.innerHTML !== html) node.innerHTML = html
    }

    node.setAttribute('contenteditable', 'true')
    node.setAttribute('spellcheck', 'true')
    node.classList.add('is-editing')
    node.focus()

    placeCaret(node, x, y)
    showFormatBar(node, { onLeave: () => commit(node) })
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
    if (!target.rich) return sanitizeInline(node.innerHTML)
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

function selectContents(node: HTMLElement): void {
    const selection = window.getSelection()
    if (!selection) return
    const range = document.createRange()
    range.selectNodeContents(node)
    selection.removeAllRanges()
    selection.addRange(range)
}

function isTypingKey(e: KeyboardEvent): boolean {
    return e.key.length === 1 && !e.altKey && !e.ctrlKey && !e.metaKey
}

function adjacentEditable(
    sheet: HTMLElement,
    node: HTMLElement,
    backwards: boolean
): HTMLElement | null {
    const editables = Array.from(sheet.querySelectorAll<HTMLElement>('.r-edit'))
    const index = editables.indexOf(node)
    return editables[index + (backwards ? -1 : 1)] ?? null
}

function photoPicker(): HTMLInputElement {
    return el('input', {
        type: 'file',
        accept: 'image/*',
        hidden: '',
        'aria-label': t('editor.preview.replacePhoto'),
        onchange: (e: Event) => {
            const input = e.target as HTMLInputElement
            const file = input.files?.[0]
            input.value = ''
            if (file) setPhotoFromFile(file)
        }
    })
}

const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_SLOP = 24

type Tap = { at: number; x: number; y: number }

/**
 * iOS Safari never synthesises `dblclick` from touches, so a second tap close in time and
 * place to the first is recognised by hand. Browsers that do synthesise it (Chrome on
 * Android) fire it right after the tap, which is why the tap handler returns the moment to
 * ignore that echo.
 */
function doubleTapDetector(): (e: PointerEvent) => boolean {
    let last: Tap | null = null
    return e => {
        const previous = last
        last = { at: e.timeStamp, x: e.clientX, y: e.clientY }
        return (
            !!previous &&
            e.timeStamp - previous.at < DOUBLE_TAP_MS &&
            Math.hypot(e.clientX - previous.x, e.clientY - previous.y) < DOUBLE_TAP_SLOP
        )
    }
}

/** Turns the preview into a second editing surface. */
export function wireInlineEdit(): void {
    const sheet = byId('sheet')
    sheet.classList.add('sheet-live')
    const picker = photoPicker()
    sheet.insertAdjacentElement('afterend', picker)
    const isDoubleTap = doubleTapDetector()
    let ignoreDblclickUntil = 0

    function editAt(target: HTMLElement | null, x: number, y: number): boolean {
        if (target?.closest('.r-photo')) {
            picker.click()
            return true
        }
        const node = target?.closest<HTMLElement>('.r-edit')
        if (!node || !sheet.contains(node) || node === active) return false
        begin(node, x, y)
        return true
    }

    sheet.addEventListener('dblclick', (e: MouseEvent) => {
        if (e.timeStamp < ignoreDblclickUntil) {
            e.preventDefault()
            return
        }
        if (editAt(e.target as HTMLElement | null, e.clientX, e.clientY)) e.preventDefault()
    })

    sheet.addEventListener('pointerup', (e: PointerEvent) => {
        if (e.pointerType !== 'touch' || !isDoubleTap(e)) return
        if (editAt(e.target as HTMLElement | null, e.clientX, e.clientY)) {
            ignoreDblclickUntil = e.timeStamp + DOUBLE_TAP_MS
        }
    })

    sheet.addEventListener('keydown', (e: KeyboardEvent) => {
        const node = active
        if (!node) {
            const focused = e.target as HTMLElement | null
            if (!focused?.matches('.r-edit') || !sheet.contains(focused)) return
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                begin(focused, 0, 0)
            } else if (isTypingKey(e)) {
                e.preventDefault()
                begin(focused, 0, 0)
                selectContents(focused)
                insertText(e.key, !!targets.get(focused)?.rich)
            }
            return
        }
        const rich = targets.get(node)?.rich

        if (e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey)) {
            commit(node)
        } else if (e.key === 'Escape') {
            e.preventDefault()
            cancel(node)
        } else if (e.key === 'Tab') {
            const next = adjacentEditable(sheet, node, e.shiftKey)
            if (!next) return
            e.preventDefault()
            commit(node)
            begin(next, 0, 0)
        } else if (e.key === 'Enter' && (!rich || e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            commit(node)
        } else if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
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
