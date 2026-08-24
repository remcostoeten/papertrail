const EXIT_DURATION = 180
const REDUCED_EXIT_DURATION = 100

const exitTimers = new WeakMap<HTMLElement, number>()

function exitDuration(): number {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? REDUCED_EXIT_DURATION
        : EXIT_DURATION
}

function clearExitTimer(node: HTMLElement): void {
    const timer = exitTimers.get(node)
    if (timer !== undefined) window.clearTimeout(timer)
    exitTimers.delete(node)
}

/** Reveals a mounted surface and transitions it from its starting style. */
export function showTransient(node: HTMLElement): void {
    clearExitTimer(node)
    node.hidden = false
    node.inert = false
    node.removeAttribute('aria-hidden')
    node.removeAttribute('data-ending-style')
    node.setAttribute('data-starting-style', '')
    window.requestAnimationFrame(() => node.removeAttribute('data-starting-style'))
}

/** Transitions a surface out before hiding it and optionally running cleanup. */
export function hideTransient(node: HTMLElement, cleanup?: () => void): void {
    clearExitTimer(node)
    if (node.hidden) {
        cleanup?.()
        return
    }
    node.inert = true
    node.setAttribute('aria-hidden', 'true')
    node.removeAttribute('data-starting-style')
    node.setAttribute('data-ending-style', '')
    const timer = window.setTimeout(() => {
        node.hidden = true
        node.removeAttribute('data-ending-style')
        exitTimers.delete(node)
        cleanup?.()
    }, exitDuration())
    exitTimers.set(node, timer)
}

/** Reports whether a transient surface is hidden or currently leaving. */
export function isTransientHidden(node: HTMLElement): boolean {
    return Boolean(node.hidden) || node.hasAttribute('data-ending-style')
}

/** Transitions a newly inserted surface without changing its visibility. */
export function enterTransient(node: HTMLElement): void {
    node.setAttribute('data-starting-style', '')
    window.requestAnimationFrame(() => node.removeAttribute('data-starting-style'))
}
