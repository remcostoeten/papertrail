import { getState, persist } from '@/app/store'
import { el } from '@/ui/dom/el'
import { IC, icon } from '@/ui/dom/icons'
import { refreshAll, refreshPreview } from '@/app/refresh'
import { t } from '@/i18n/locale'
import { escapeHtml, isEmptyRich, safeHref, sanitizeHtml, toRichHtml } from '@/shared/sanitize'

type FieldOptions = {
    placeholder?: string
    hint?: string
    textarea?: boolean
}

let fieldNumber = 0

function fieldId(): string {
    fieldNumber += 1
    return `resume-field-${fieldNumber}`
}

function commit(onChange: (value: string) => void, value: string): void {
    onChange(value)
    refreshPreview()
    persist()
}

export function fieldInput(
    labelText: string,
    value: string,
    onChange: (value: string) => void,
    opts: FieldOptions = {}
): HTMLDivElement {
    const id = fieldId()
    const input = el(opts.textarea ? 'textarea' : 'input', {
        id,
        placeholder: opts.placeholder ?? '',
        oninput: (e: Event) => commit(onChange, (e.target as HTMLInputElement).value)
    })
    input.value = value

    return el('div', { class: 'field' }, [
        el('label', { for: id, text: labelText }),
        input,
        opts.hint ? el('div', { class: 'hint', text: opts.hint }) : null
    ])
}

export function setPhotoFromFile(file: File): void {
    const reader = new FileReader()
    reader.onload = () => {
        const img = new Image()
        img.onload = () => {
            const scale = Math.min(1, 320 / Math.max(img.width, img.height))
            const canvas = document.createElement('canvas')
            canvas.width = Math.max(1, Math.round(img.width * scale))
            canvas.height = Math.max(1, Math.round(img.height * scale))
            canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
            try {
                getState().personal.photo = canvas.toDataURL('image/jpeg', 0.85)
            } catch {
                return
            }
            refreshAll()
            persist()
        }
        if (typeof reader.result === 'string') img.src = reader.result
    }
    reader.readAsDataURL(file)
}

export function richField(
    labelText: string,
    value: string,
    onChange: (value: string) => void,
    opts: FieldOptions = {}
): HTMLDivElement {
    const labelId = fieldId()
    const box = el('div', {
        class: 'rich-box',
        contenteditable: 'true',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelId,
        oninput: () => commit(onChange, box.innerHTML),
        onblur: () => {
            let cleaned = sanitizeHtml(box.innerHTML)
            if (isEmptyRich(cleaned)) cleaned = ''
            if (cleaned !== box.innerHTML) box.innerHTML = cleaned
            commit(onChange, cleaned)
        },
        onpaste: (e: ClipboardEvent) => {
            e.preventDefault()
            const text = e.clipboardData?.getData('text/plain') ?? ''
            document.execCommand('insertHTML', false, escapeHtml(text).replace(/\n/g, '<br>'))
        }
    })
    box.innerHTML = toRichHtml(value)

    function cmd(label: string, html: string, command: string, arg?: string): HTMLButtonElement {
        return el('button', {
            type: 'button',
            'data-tip': label,
            'aria-label': label,
            html,
            onmousedown: (e: Event) => e.preventDefault(),
            onclick: () => {
                box.focus()
                document.execCommand(command, false, arg ?? undefined)
                commit(onChange, box.innerHTML)
            }
        })
    }

    let savedRange: Range | null = null
    const linkInput = el('input', {
        placeholder: 'https://example.com',
        'aria-label': t('editor.rich.linkUrl')
    })

    function applyLink(): void {
        const url = safeHref(linkInput.value)
        linkRow.style.display = 'none'
        if (!url || !savedRange) return
        box.focus()
        const sel = window.getSelection()
        if (!sel) return
        sel.removeAllRanges()
        sel.addRange(savedRange)
        document.execCommand('createLink', false, url)
        commit(onChange, sanitizeHtml(box.innerHTML))
    }

    const linkRow = el('div', { class: 'link-row' }, [
        linkInput,
        el('button', {
            type: 'button',
            class: 'btn small',
            text: t('editor.rich.addLink'),
            onclick: applyLink
        }),
        el('button', {
            type: 'button',
            class: 'btn small ghost',
            text: t('editor.rich.cancel'),
            onclick: () => {
                linkRow.style.display = 'none'
            }
        })
    ])
    linkRow.style.display = 'none'

    linkInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault()
            applyLink()
        }
        if (e.key === 'Escape') linkRow.style.display = 'none'
    })

    const linkBtn = el('button', {
        type: 'button',
        'data-tip': t('editor.rich.link'),
        'aria-label': t('editor.rich.link'),
        html: '&#128279;',
        onmousedown: (e: Event) => e.preventDefault(),
        onclick: () => {
            const sel = window.getSelection()
            if (!sel?.rangeCount || !sel.anchorNode || !box.contains(sel.anchorNode)) return
            const anchor =
                sel.anchorNode.nodeType === Node.ELEMENT_NODE
                    ? (sel.anchorNode as Element)
                    : sel.anchorNode.parentElement
            if (anchor?.closest('a')) {
                document.execCommand('unlink')
                commit(onChange, box.innerHTML)
                return
            }
            if (sel.isCollapsed) return
            savedRange = sel.getRangeAt(0).cloneRange()
            linkInput.value = ''
            linkRow.style.display = 'flex'
            linkInput.focus()
        }
    })

    return el('div', { class: 'field' }, [
        el('span', { class: 'field-label', id: labelId, text: labelText }),
        el('div', { class: 'rich-toolbar' }, [
            cmd(t('editor.rich.bold'), 'B', 'bold'),
            cmd(t('editor.rich.italic'), '<i>I</i>', 'italic'),
            cmd(t('editor.rich.underline'), '<u>U</u>', 'underline'),
            cmd(t('editor.rich.bullets'), icon(IC.listBullets).outerHTML, 'insertUnorderedList'),
            cmd(t('editor.rich.numbered'), icon(IC.listNumbered).outerHTML, 'insertOrderedList'),
            linkBtn,
            cmd(t('editor.rich.clear'), '&#10005;', 'removeFormat')
        ]),
        linkRow,
        box,
        opts.hint ? el('div', { class: 'hint', text: opts.hint }) : null
    ])
}

export function applyAndRefresh(): void {
    refreshAll()
    persist()
}
