type ButtonStatus = 'idle' | 'busy' | 'done' | 'error'

const MIN_BUSY_MS = 500
const REVERT_MS = 2000

const timers = new WeakMap<HTMLButtonElement, number>()

/**
 * Drives a stacked-face status button (`.btn-status`): busy while `task` runs — held at
 * least `MIN_BUSY_MS` so the spinner never flashes — then done or error (rethrown),
 * reverting to idle after `REVERT_MS`.
 */
export async function withButtonStatus<T>(
    button: HTMLButtonElement,
    task: () => Promise<T>
): Promise<T> {
    setStatus(button, 'busy')
    const started = performance.now()
    try {
        const result = await task()
        await holdBusy(started)
        setStatus(button, 'done')
        return result
    } catch (e) {
        await holdBusy(started)
        setStatus(button, 'error')
        throw e
    }
}

/** Guards click handlers against re-entry without disabling the button mid-animation. */
export function isBusy(button: HTMLButtonElement): boolean {
    return button.dataset.status === 'busy'
}

function setStatus(button: HTMLButtonElement, status: ButtonStatus): void {
    const pending = timers.get(button)
    if (pending) clearTimeout(pending)
    button.dataset.status = status
    button.ariaBusy = status === 'busy' ? 'true' : null
    if (status === 'done' || status === 'error') {
        timers.set(
            button,
            window.setTimeout(() => setStatus(button, 'idle'), REVERT_MS)
        )
    }
}

function holdBusy(started: number): Promise<void> {
    const remaining = MIN_BUSY_MS - (performance.now() - started)
    if (remaining <= 0) return Promise.resolve()
    return new Promise(resolve => setTimeout(resolve, remaining))
}
