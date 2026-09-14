import { persist } from '@/app/store'
import { el } from '@/ui/dom/el'
import { IC, icon } from '@/ui/dom/icons'
import { refreshAll } from '@/app/refresh'
import { t } from '@/i18n/locale'

type DragState = {
    kind: string
    owner: unknown
    index: number
}

type MotionPositions = Map<string, DOMRect>

const MOTION_SELECTORS: Record<string, string> = {
    section: '[data-motion-section-id]',
    entry: '.entry[data-motion-id]',
    contact: '.contact-row[data-motion-id]'
}

let dragState: DragState | null = null

function capturePositions(kind: string): MotionPositions {
    const selector = MOTION_SELECTORS[kind]
    const positions: MotionPositions = new Map()
    if (!selector) return positions
    document.querySelectorAll<HTMLElement>(selector).forEach(node => {
        const id = node.dataset.motionSectionId ?? node.dataset.motionId
        if (id) positions.set(id, node.getBoundingClientRect())
    })
    return positions
}

function animateReorder(kind: string, before: MotionPositions): void {
    const selector = MOTION_SELECTORS[kind]
    if (!selector || typeof Element.prototype.animate !== 'function') return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelectorAll<HTMLElement>(selector).forEach(node => {
        const id = node.dataset.motionSectionId ?? node.dataset.motionId
        const previous = id ? before.get(id) : undefined
        if (!previous) return
        const current = node.getBoundingClientRect()
        const x = previous.left - current.left
        const y = previous.top - current.top
        if (x === 0 && y === 0) return
        if (reduceMotion) {
            node.animate([{ opacity: 0.94 }, { opacity: 1 }], {
                duration: 100,
                easing: 'cubic-bezier(0.23, 1, 0.32, 1)'
            })
            return
        }
        node.animate(
            [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
            {
                duration: 220,
                easing: 'cubic-bezier(0.77, 0, 0.175, 1)'
            }
        )
    })
}

export function move<T>(arr: T[], from: number, to: number): void {
    if (to < 0 || to >= arr.length) return
    const [item] = arr.splice(from, 1)
    if (item === undefined) return
    arr.splice(to, 0, item)
}

export function clearDropMarks(): void {
    document.querySelectorAll('.drop-before, .drop-after').forEach(node => {
        node.classList.remove('drop-before')
        node.classList.remove('drop-after')
    })
}

/**
 * Turns `source` into the drag source that reorders `owner`, dragging `target`
 * (the element the user sees move, which may be an ancestor of `source`).
 */
export function dragSource(
    source: HTMLElement,
    kind: string,
    owner: unknown,
    index: number,
    target: HTMLElement
): void {
    source.draggable = true
    source.addEventListener('dragstart', e => {
        dragState = { kind, owner, index }
        if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', '')
            e.dataTransfer.setDragImage(target, 16, 16)
        }
        target.classList.add('dragging')
    })
    source.addEventListener('dragend', () => {
        dragState = null
        target.classList.remove('dragging')
        clearDropMarks()
    })
}

export function dragGrip(
    kind: string,
    owner: unknown,
    index: number,
    target: HTMLElement
): HTMLSpanElement {
    const grip = el(
        'span',
        {
            class: 'drag-grip',
            'data-tip': t('editor.section.dragToReorder'),
            'aria-hidden': 'true'
        },
        [icon(IC.grip, 'grip')]
    )
    dragSource(grip, kind, owner, index, target)
    return grip
}

export function dropTarget<T>(
    node: HTMLElement,
    kind: string,
    owner: unknown,
    index: number,
    list: T[]
): void {
    function accepts(): boolean {
        return dragState !== null && dragState.kind === kind && dragState.owner === owner
    }

    function isAfter(e: DragEvent): boolean {
        const rect = node.getBoundingClientRect()
        return e.clientY > rect.top + rect.height / 2
    }

    node.addEventListener('dragover', e => {
        if (!accepts()) return
        e.preventDefault()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        const after = isAfter(e)
        node.classList.toggle('drop-before', !after)
        node.classList.toggle('drop-after', after)
    })

    node.addEventListener('dragleave', () => {
        node.classList.remove('drop-before')
        node.classList.remove('drop-after')
    })

    node.addEventListener('drop', e => {
        if (!dragState || !accepts()) return
        e.preventDefault()
        const from = dragState.index
        const before = capturePositions(dragState.kind)
        let to = index + (isAfter(e) ? 1 : 0)
        if (to > from) to -= 1
        dragState = null
        clearDropMarks()
        if (to !== from) move(list, from, to)
        refreshAll()
        if (to !== from) animateReorder(kind, before)
        persist()
    })
}
