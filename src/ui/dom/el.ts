/** `(e: never) => void` accepts any concrete event handler (DragEvent, ClipboardEvent, …). */
type AnyEventHandler = (e: never) => void

export type AttrValue = string | number | boolean | null | undefined | AnyEventHandler

type Attrs = Record<string, AttrValue>

function toText(value: AttrValue): string {
    if (value === null || value === undefined) return ''
    if (typeof value === 'function') return ''
    return String(value)
}

/**
 * Creates an element. `text` sets textContent, `html` sets innerHTML,
 * `on*` keys register listeners, everything else becomes an attribute.
 * `null`, `undefined` and `false` attributes are left off entirely, so
 * `{ disabled: busy }` reads as the boolean attribute it looks like.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attrs?: Attrs | null,
    children?: (Node | null | undefined)[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag)
    if (attrs) {
        Object.keys(attrs).forEach(key => {
            const value = attrs[key]
            if (key === 'text') node.textContent = toText(value)
            else if (key === 'html') node.innerHTML = toText(value)
            else if (key.slice(0, 2) === 'on')
                node.addEventListener(key.slice(2), value as EventListener)
            else if (value === null || value === undefined || value === false) return
            else node.setAttribute(key, toText(value))
        })
    }
    ;(children ?? []).forEach(child => {
        if (child) node.appendChild(child)
    })
    return node
}

export function frag(children: (Node | null | undefined)[]): DocumentFragment {
    const f = document.createDocumentFragment()
    children.forEach(child => {
        if (child) f.appendChild(child)
    })
    return f
}

export function clear(node: Element): void {
    node.textContent = ''
}

/** Throws rather than returning null, so bootstrap fails loudly on a markup typo. */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const node = document.getElementById(id)
    if (!node) throw new Error(`missing element #${id}`)
    return node as T
}
