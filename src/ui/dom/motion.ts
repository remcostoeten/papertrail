const EXIT_DURATION = 180
const REDUCED_EXIT_DURATION = 100
const COLLAPSE_DURATION = 240
const COLLAPSE_EASING = 'cubic-bezier(0.77, 0, 0.175, 1)'

const exitTimers = new WeakMap<HTMLElement, number>()
const collapseAnimations = new WeakMap<HTMLElement, Animation>()

function prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function exitDuration(): number {
    return prefersReducedMotion() ? REDUCED_EXIT_DURATION : EXIT_DURATION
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

type BoxState = {
    height: string
    paddingTop: string
    paddingBottom: string
    borderTopWidth: string
}

function boxState(node: HTMLElement): BoxState {
    const style = window.getComputedStyle(node)
    return {
        height: `${node.getBoundingClientRect().height}px`,
        paddingTop: style.paddingTop,
        paddingBottom: style.paddingBottom,
        borderTopWidth: style.borderTopWidth
    }
}

/**
 * Runs `apply` — which must flip the collapsed state — then animates `node` from the box
 * it had before to the one it has after. Both resting states stay pure CSS, so reduced
 * motion and a browser without `Element.animate` land on the plain snap rather than a
 * half-played transition. `overflow` is clamped only for the duration of the run so the
 * focus rings inside the panel are not permanently clipped.
 */
export function animateCollapse(node: HTMLElement, apply: () => void): void {
    const running = collapseAnimations.get(node)
    if (running) running.cancel()
    // A run that never reached `settle` — a tab backgrounded mid-animation drops the finish
    // event — would otherwise leave the clamp on and clip the focus rings of the fields
    // inside for good. Every entry point clears it, so the stale value cannot outlive a run.
    collapseAnimations.delete(node)
    node.style.removeProperty('overflow')

    if (typeof Element.prototype.animate !== 'function' || prefersReducedMotion()) {
        apply()
        return
    }

    const from = boxState(node)
    apply()
    const to = boxState(node)

    node.style.overflow = 'hidden'
    const animation = node.animate([from, to], {
        duration: COLLAPSE_DURATION,
        easing: COLLAPSE_EASING
    })
    collapseAnimations.set(node, animation)

    function settle(): void {
        if (collapseAnimations.get(node) !== animation) return
        collapseAnimations.delete(node)
        node.style.removeProperty('overflow')
    }

    animation.addEventListener('finish', settle)
    animation.addEventListener('cancel', settle)
}
