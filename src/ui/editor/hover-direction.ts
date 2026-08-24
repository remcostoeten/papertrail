type Edge = 'top' | 'right' | 'bottom' | 'left'

const WIPES: Record<Edge, { origin: string; from: string }> = {
    top: { origin: 'center top', from: 'scaleY(0)' },
    right: { origin: 'right center', from: 'scaleX(0)' },
    bottom: { origin: 'center bottom', from: 'scaleY(0)' },
    left: { origin: 'left center', from: 'scaleX(0)' }
}

const EDGES: Edge[] = ['top', 'right', 'bottom', 'left']

/**
 * Which edge of `rect` the pointer crossed, from its position at the moment it
 * entered or left. Normalising x by the aspect ratio is what keeps a wide, short
 * row from reporting `left`/`right` for a pointer that plainly came from above.
 */
function edgeFor(rect: DOMRect, clientX: number, clientY: number): Edge {
    const x = (clientX - rect.left - rect.width / 2) * (rect.height / rect.width || 1)
    const y = clientY - rect.top - rect.height / 2
    const quadrant = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 180) / 90)
    return EDGES[(quadrant + 3) % 4] ?? 'top'
}

function setWipe(row: HTMLElement, edge: Edge): void {
    const wipe = WIPES[edge]
    row.style.setProperty('--wipe-origin', wipe.origin)
    row.style.setProperty('--wipe-from', wipe.from)
}

/**
 * Makes the hover fill on `.nav-item` rows wipe in from the edge the pointer
 * crossed and back out the way it left. Delegated, so it survives the nav being
 * re-rendered from scratch on every state change.
 */
export function wireDirectionalHover(container: HTMLElement): void {
    const leaving = new WeakMap<HTMLElement, number>()

    container.addEventListener('pointerover', event => {
        const target = event.target as HTMLElement | null
        const row = target?.closest<HTMLElement>('.nav-item')
        if (!row) return
        const from = event.relatedTarget as Node | null
        if (from && row.contains(from)) return

        const pending = leaving.get(row)
        if (pending !== undefined) {
            clearTimeout(pending)
            leaving.delete(row)
        }
        row.classList.remove('is-leaving')
        setWipe(row, edgeFor(row.getBoundingClientRect(), event.clientX, event.clientY))
    })

    container.addEventListener('pointerout', event => {
        const target = event.target as HTMLElement | null
        const row = target?.closest<HTMLElement>('.nav-item')
        if (!row) return
        const to = event.relatedTarget as Node | null
        if (to && row.contains(to)) return

        setWipe(row, edgeFor(row.getBoundingClientRect(), event.clientX, event.clientY))
        row.classList.add('is-leaving')
        leaving.set(
            row,
            window.setTimeout(() => {
                row.classList.remove('is-leaving')
                leaving.delete(row)
            }, 200)
        )
    })
}
