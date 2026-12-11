import { el } from './el'

type Side = 'top' | 'bottom' | 'left' | 'right'

const SIDES: readonly Side[] = ['top', 'bottom', 'left', 'right']
const GAP = 8
const EDGE = 8
const OPEN_DELAY = 260
const WARM_WINDOW = 400
const HOLD_AFTER_CLOSE = 260

let tipEl: HTMLElement | null = null
let labelEl: HTMLElement | null = null
let keyEl: HTMLElement | null = null
let anchor: HTMLElement | null = null
let openTimer = 0
let closedAt = 0
let warm = false

function isSide(value: string | undefined): value is Side {
    return !!value && SIDES.includes(value as Side)
}

function hasVisibleText(node: HTMLElement): boolean {
    return node.textContent.trim().length > 0
}

/**
 * Native `title` and icon-only `aria-label` both become poppy tooltips. A fresh `title` wins
 * over the cached tip, and the `aria-label` is read live rather than cached, so a label
 * rewritten on a locale switch never leaves the tooltip in the old language.
 */
function tipText(node: HTMLElement): string {
    const title = node.getAttribute('title')
    if (title) {
        node.dataset.tip = title
        node.removeAttribute('title')
        return title
    }
    const own = node.dataset.tip
    if (own) return own
    const label = node.getAttribute('aria-label')
    return label && !hasVisibleText(node) ? label : ''
}

function host(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Node)) return null
    const node = target instanceof HTMLElement ? target : target.parentElement
    const found = node?.closest<HTMLElement>('[data-tip], [title], [aria-label]')
    if (!found || found.dataset.tipOff !== undefined) return null
    if (found.matches('input, textarea, select, [contenteditable="true"]')) return null
    if (found.getAttribute('aria-expanded') === 'true') return null
    return tipText(found) ? found : null
}

function defaultSide(node: HTMLElement): Side {
    if (node.closest('.stage-tools')) return 'left'
    if (node.closest('.appbar')) return 'bottom'
    return 'top'
}

function sideOf(node: HTMLElement): Side {
    const wanted = node.dataset.tipSide
    return isSide(wanted) ? wanted : defaultSide(node)
}

/** Splits "Undo (Ctrl+Z)" into its label and its shortcut chip. */
function parts(text: string): { label: string; key: string } {
    const match = /^(.*\S)\s*\(([^()]{1,18})\)$/.exec(text)
    if (!match) return { label: text, key: '' }
    return { label: match[1] ?? text, key: match[2] ?? '' }
}

function ensureTip(): HTMLElement {
    if (tipEl) return tipEl
    labelEl = el('span', { class: 'tip-label' })
    keyEl = el('span', { class: 'tip-key' })
    tipEl = el('div', { class: 'tip', role: 'tooltip', 'aria-hidden': 'true' }, [labelEl, keyEl])
    document.body.appendChild(tipEl)
    return tipEl
}

function fits(side: Side, rect: DOMRect, w: number, h: number): boolean {
    if (side === 'top') return rect.top - GAP - h >= EDGE
    if (side === 'bottom') return rect.bottom + GAP + h <= innerHeight - EDGE
    if (side === 'left') return rect.left - GAP - w >= EDGE
    return rect.right + GAP + w <= innerWidth - EDGE
}

function clamp(value: number, max: number): number {
    return Math.max(EDGE, Math.min(value, max - EDGE))
}

function place(node: HTMLElement, tip: HTMLElement): Side {
    const rect = node.getBoundingClientRect()
    const { width, height } = tip.getBoundingClientRect()
    const wanted = sideOf(node)
    const side = fits(wanted, rect, width, height)
        ? wanted
        : (SIDES.find(candidate => fits(candidate, rect, width, height)) ?? wanted)

    const vertical = side === 'top' || side === 'bottom'
    let left: number
    if (vertical) left = clamp(rect.left + rect.width / 2 - width / 2, innerWidth - width)
    else if (side === 'left') left = rect.left - GAP - width
    else left = rect.right + GAP

    let top: number
    if (side === 'top') top = rect.top - GAP - height
    else if (side === 'bottom') top = rect.bottom + GAP
    else top = clamp(rect.top + rect.height / 2 - height / 2, innerHeight - height)

    tip.style.left = `${Math.round(left)}px`
    tip.style.top = `${Math.round(top)}px`
    return side
}

function show(node: HTMLElement): void {
    const tip = ensureTip()
    const { label, key } = parts(tipText(node))
    labelEl!.textContent = label
    keyEl!.textContent = key
    keyEl!.hidden = !key
    tip.dataset.side = 'top'
    tip.classList.add('measuring')
    tip.classList.remove('on', 'instant')
    tip.dataset.side = place(node, tip)
    tip.classList.remove('measuring')
    if (warm) tip.classList.add('instant')
    tip.getBoundingClientRect()
    tip.classList.add('on')
    tip.setAttribute('aria-hidden', 'false')
    anchor = node
}

function hide(): void {
    clearTimeout(openTimer)
    openTimer = 0
    if (!anchor) return
    anchor = null
    closedAt = performance.now()
    warm = true
    setTimeout(() => {
        if (!anchor && performance.now() - closedAt >= WARM_WINDOW - 1) warm = false
    }, WARM_WINDOW)
    tipEl?.classList.remove('on', 'instant')
    tipEl?.setAttribute('aria-hidden', 'true')
}

function open(node: HTMLElement, immediate: boolean): void {
    if (anchor === node) return
    clearTimeout(openTimer)
    const delay =
        immediate || (warm && performance.now() - closedAt < HOLD_AFTER_CLOSE) ? 0 : OPEN_DELAY
    if (delay === 0) {
        show(node)
        return
    }
    openTimer = window.setTimeout(() => show(node), delay)
}

/** One floating tooltip, delegated over the whole document. */
export function wireTooltips(): void {
    document.addEventListener('pointerover', e => {
        if (e.pointerType === 'touch') return
        const node = host(e.target)
        if (!node) {
            if (anchor && !anchor.contains(e.target as Node)) hide()
            return
        }
        open(node, false)
    })
    document.addEventListener('pointerdown', hide)
    document.addEventListener('focusin', e => {
        const node = host(e.target)
        if (!node || !node.matches(':focus-visible')) {
            hide()
            return
        }
        open(node, true)
    })
    document.addEventListener('focusout', hide)
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') hide()
    })
    window.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    window.addEventListener('resize', hide)
}

/** Labels a node for the tooltip layer, replacing any native `title`. */
export function tip(node: HTMLElement, text: string, side?: Side): HTMLElement {
    node.dataset.tip = text
    node.removeAttribute('title')
    if (side) node.dataset.tipSide = side
    if (anchor === node) show(node)
    return node
}
