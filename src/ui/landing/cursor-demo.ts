import { el } from '@/ui/dom/el'

/** Figma-style multiplayer arrow: white fill, dark outline, legible on both themes. */
const ARROW_SVG =
    '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M5.5 3.21V20.79c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87c.45 0 .67-.54.35-.85L6.35 2.85a.5.5 0 0 0-.85.36Z" ' +
    'fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>'

/** Where the arrow's hotspot sits inside the 22px svg, so the tip lands on the target. */
const TIP_X = 5
const TIP_Y = 3

type Demo = {
    host: HTMLElement
    cursor: HTMLElement
    x: number
    y: number
    bowSign: number
    cancelled: boolean
    openedPopover: boolean
}

type Vec = { x: number; y: number }

/** Ballistic hand motion: a fast launch into a long deceleration, no symmetry. */
const GLIDE_EASE = 'cubic-bezier(0.3, 0.05, 0.15, 1)'

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => window.setTimeout(resolve, ms))
}

function cubicAt(a: Vec, c1: Vec, c2: Vec, b: Vec, t: number): Vec {
    const u = 1 - t
    const w0 = u * u * u
    const w1 = 3 * u * u * t
    const w2 = 3 * u * t * t
    const w3 = t * t * t
    return {
        x: w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
        y: w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y
    }
}

/**
 * Keyframes for one hand-like move: a cubic bezier bowed sideways off the
 * straight line, straightening out on approach, with a slight overshoot along
 * the final tangent so the arrow settles onto the target instead of braking
 * dead on a rail.
 */
function glideFrames(from: Vec, to: Vec, bow: number): Keyframe[] {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const distance = Math.hypot(dx, dy)
    const nx = -dy / distance
    const ny = dx / distance
    const c1 = { x: from.x + dx * 0.25 + nx * bow, y: from.y + dy * 0.25 + ny * bow }
    const c2 = { x: from.x + dx * 0.68 + nx * bow * 0.35, y: from.y + dy * 0.68 + ny * bow * 0.35 }
    const approach = Math.hypot(to.x - c2.x, to.y - c2.y) || 1
    const ax = (to.x - c2.x) / approach
    const ay = (to.y - c2.y) / approach
    const overshoot = Math.min(4.5, distance * 0.035)
    const steps = 30
    const frames: Keyframe[] = []
    for (let i = 0; i <= steps; i++) {
        const p = i / steps
        const pos =
            p < 0.86
                ? cubicAt(from, c1, c2, to, p / 0.86)
                : {
                      x: to.x + ax * Math.sin(((p - 0.86) / 0.14) * Math.PI) * overshoot,
                      y: to.y + ay * Math.sin(((p - 0.86) / 0.14) * Math.PI) * overshoot
                  }
        frames.push({ transform: `translate(${pos.x - TIP_X}px, ${pos.y - TIP_Y}px)` })
    }
    return frames
}

function pointAt(demo: Demo, target: Element, fx = 0.5, fy = 0.5): { x: number; y: number } {
    const host = demo.host.getBoundingClientRect()
    const rect = target.getBoundingClientRect()
    return {
        x: rect.left - host.left + rect.width * fx,
        y: rect.top - host.top + rect.height * fy
    }
}

function place(demo: Demo, x: number, y: number): void {
    demo.cursor.style.transform = `translate(${x - TIP_X}px, ${y - TIP_Y}px)`
    demo.x = x
    demo.y = y
}

/* The inline transform is committed to the endpoint before the animation runs, so
   a cancel mid-flight only fades the cursor out along its path — it never snaps. */
async function glideTo(demo: Demo, target: Element, fx = 0.5, fy = 0.5): Promise<void> {
    const point = pointAt(demo, target, fx, fy)
    const from = { x: demo.x, y: demo.y }
    const distance = Math.hypot(point.x - from.x, point.y - from.y)
    if (distance < 2) return
    demo.bowSign = -demo.bowSign
    const bow = Math.min(52, distance * 0.18) * demo.bowSign
    const duration = Math.round(Math.min(950, 300 + distance * 0.85))
    const frames = glideFrames(from, point, bow)
    place(demo, point.x, point.y)
    demo.cursor.animate(frames, { duration, easing: GLIDE_EASE })
    await sleep(duration + 50)
}

async function press(demo: Demo, target: HTMLElement): Promise<void> {
    demo.cursor.classList.add('is-pressing')
    target.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(0.97)' }, { transform: 'scale(1)' }],
        { duration: 240, easing: 'ease-out' }
    )
    await sleep(110)
    if (!demo.cancelled) target.click()
    demo.cursor.classList.remove('is-pressing')
    await sleep(160)
}

function fadeOut(demo: Demo): void {
    demo.cursor.classList.remove('is-live')
    window.setTimeout(() => demo.cursor.remove(), 260)
}

type Pick = { target: HTMLElement; dwell: number }
type Stop = { button: HTMLElement; picks: Pick[] }

/**
 * The tour, tool by tool: a margin gutter, then a sidebar, then home; a second
 * accent and back; a sans face and back. Every stop ends on the default, so the
 * hero settles into the same page a first-time visitor loads.
 */
const SCRIPT: Array<{ tool: string; picks: Array<[string, number]> }> = [
    {
        tool: 'template',
        picks: [
            ['.tpl-option[data-tpl="ledger"]', 700],
            ['.tpl-option[data-tpl="split"]', 700],
            ['.tpl-option[data-tpl="classic"]', 450]
        ]
    },
    {
        tool: 'accent',
        picks: [
            ['.swatch:nth-child(3)', 650],
            ['.swatch:nth-child(1)', 420]
        ]
    },
    {
        tool: 'font',
        picks: [
            ['.seg button:nth-child(2)', 700],
            ['.seg button:nth-child(1)', 420]
        ]
    }
]

/** Resolves the script against the mounted rail; empty if any part of it is missing. */
function readStops(tools: HTMLElement): Stop[] {
    const stops: Stop[] = []
    for (const entry of SCRIPT) {
        const item = tools.querySelector<HTMLElement>(`.tool[data-tool="${entry.tool}"]`)
        const button = item?.querySelector<HTMLElement>('.tool-btn')
        if (!item || !button) return []
        const picks: Pick[] = []
        for (const [selector, dwell] of entry.picks) {
            const target = item.querySelector<HTMLElement>(selector)
            if (!target) return []
            picks.push({ target, dwell })
        }
        stops.push({ button, picks })
    }
    return stops
}

/**
 * Plays a one-shot guided tour of the appearance rail with a ghost cursor.
 * Purely decorative: any real pointer or keyboard engagement with the mock
 * cancels it instantly and hands the controls back untouched.
 */
export function runCursorDemo(): void {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const foundHost = document.querySelector<HTMLElement>('.shot')
    const foundMock = document.getElementById('appMock')
    const foundTools = document.getElementById('mockTools')
    const foundSheet = document.querySelector<HTMLElement>('.demo-sheet')
    if (!foundHost || !foundMock || !foundTools || !foundSheet) return
    if (foundTools.offsetParent === null) return
    const host = foundHost
    const mock = foundMock
    const tools = foundTools
    const sheet = foundSheet

    const stops = readStops(tools)
    if (!stops.length) return

    const cursor = el('div', { class: 'demo-cursor', 'aria-hidden': 'true', html: ARROW_SVG })
    const demo: Demo = {
        host,
        cursor,
        x: 0,
        y: 0,
        bowSign: 1,
        cancelled: false,
        openedPopover: false
    }

    let moveOrigin: { x: number; y: number } | null = null

    function closeOpenTool(): void {
        const open = tools.querySelector<HTMLElement>('.tool.open')
        if (!open) return
        open.classList.remove('open')
        open.querySelector('.tool-btn')?.setAttribute('aria-expanded', 'false')
    }

    function cancel(closePopover: boolean): void {
        if (demo.cancelled) return
        demo.cancelled = true
        removeListeners()
        tools.classList.remove('demo-hover')
        if (closePopover && demo.openedPopover) closeOpenTool()
        fadeOut(demo)
    }

    function onPointerDown(event: PointerEvent): void {
        cancel(!tools.contains(event.target as Node))
    }

    function onFocusIn(): void {
        cancel(false)
    }

    function onPointerMove(event: PointerEvent): void {
        if (!moveOrigin) {
            moveOrigin = { x: event.clientX, y: event.clientY }
            return
        }
        if (Math.hypot(event.clientX - moveOrigin.x, event.clientY - moveOrigin.y) > 24) {
            cancel(false)
        }
    }

    function removeListeners(): void {
        mock.removeEventListener('pointerdown', onPointerDown)
        mock.removeEventListener('focusin', onFocusIn)
        mock.removeEventListener('pointermove', onPointerMove)
    }

    mock.addEventListener('pointerdown', onPointerDown)
    mock.addEventListener('focusin', onFocusIn)
    mock.addEventListener('pointermove', onPointerMove)

    async function run(): Promise<void> {
        await sleep(650)
        if (demo.cancelled) return

        const start = pointAt(demo, sheet, 0.62, 0.3)
        place(demo, start.x, start.y)
        host.appendChild(cursor)
        cursor.getBoundingClientRect()
        cursor.classList.add('is-live')
        await sleep(350)
        if (demo.cancelled) return

        /* Each tool button closes whichever popover the last one left open, so the
           cursor only ever has to reach for the next tool — no closing detour. */
        for (const [i, stop] of stops.entries()) {
            await glideTo(demo, stop.button, 0.5, 0.55)
            if (demo.cancelled) return
            if (i === 0) {
                tools.classList.add('demo-hover')
                await sleep(280)
                if (demo.cancelled) return
            }

            await press(demo, stop.button)
            demo.openedPopover = true
            await sleep(220)
            if (demo.cancelled) return

            for (const pick of stop.picks) {
                await glideTo(demo, pick.target, 0.5, 0.42)
                if (demo.cancelled) return
                await press(demo, pick.target)
                await sleep(pick.dwell)
                if (demo.cancelled) return
            }
        }

        const last = stops[stops.length - 1]
        if (last) {
            await glideTo(demo, last.button, 0.14, 0.55)
            if (demo.cancelled) return
            await press(demo, last.button)
        }
        demo.openedPopover = false
        await sleep(120)
        if (demo.cancelled) return

        demo.cancelled = true
        removeListeners()
        tools.classList.remove('demo-hover')
        fadeOut(demo)
    }

    void run()
}
