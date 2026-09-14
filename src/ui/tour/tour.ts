import { track } from '@/analytics/track'
import { byId, el } from '@/ui/dom/el'
import { IC, icon } from '@/ui/dom/icons'
import { noop } from '@/shared/noop'
import { TOUR_KEY } from '@/core/constants'
import { onLocaleChange, t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { TOUR_STEPS } from './steps'

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right'

export type TourStep = {
    id: string
    title: MessageKey
    /** Trusted markup: rendered as HTML so a step can show a `<kbd>`. */
    body: MessageKey
    target?: () => HTMLElement | null
    place?: TourPlacement
    enter?: () => void
    exit?: () => void
}

type Rect = { top: number; left: number; width: number; height: number }

const SPOT_PAD = 6
const CARD_GAP = 16
const EDGE = 14
const SETTLE_MS = [0, 90, 220, 340]

let overlay: HTMLElement | null = null
let card: HTMLElement | null = null
let spot: HTMLElement | null = null
let dots: HTMLElement | null = null
let steps: TourStep[] = []
let index = 0
let settleTimers: number[] = []
let lastFocus: HTMLElement | null = null
let welcome: HTMLElement | null = null
let welcomeLabels: [HTMLElement, MessageKey][] = []
let stopRelabel: (() => void) | null = null

function hasSeenTour(): boolean {
    try {
        return localStorage.getItem(TOUR_KEY) === 'done'
    } catch {
        noop()
        return true
    }
}

function markTourSeen(): void {
    try {
        localStorage.setItem(TOUR_KEY, 'done')
    } catch {
        noop()
    }
}

function visibleTarget(step: TourStep): HTMLElement | null {
    const node = step.target?.() ?? null
    if (!node) return null
    const rect = node.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0 ? node : null
}

function fitsHorizontally(width: number): boolean {
    return width + CARD_GAP * 2 + EDGE * 2 < window.innerWidth
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}

function anchorFor(rect: Rect, size: Rect, place: TourPlacement): { top: number; left: number } {
    const midX = rect.left + rect.width / 2 - size.width / 2
    const midY = rect.top + rect.height / 2 - size.height / 2
    if (place === 'top') return { top: rect.top - CARD_GAP - size.height, left: midX }
    if (place === 'bottom') return { top: rect.top + rect.height + CARD_GAP, left: midX }
    if (place === 'left') return { top: midY, left: rect.left - CARD_GAP - size.width }
    return { top: midY, left: rect.left + rect.width + CARD_GAP }
}

function roomFor(rect: Rect, size: Rect, place: TourPlacement): number {
    if (place === 'top') return rect.top - size.height - CARD_GAP
    if (place === 'bottom')
        return window.innerHeight - (rect.top + rect.height) - size.height - CARD_GAP
    if (place === 'left') return rect.left - size.width - CARD_GAP
    return window.innerWidth - (rect.left + rect.width) - size.width - CARD_GAP
}

function choosePlacement(rect: Rect, size: Rect, wanted: TourPlacement): TourPlacement {
    const order: TourPlacement[] = [wanted, 'bottom', 'top', 'right', 'left']
    return order.find(place => roomFor(rect, size, place) > EDGE) ?? wanted
}

function centerCard(size: Rect): void {
    if (!card) return
    card.dataset.place = 'center'
    card.style.top = `${Math.round((window.innerHeight - size.height) / 2)}px`
    card.style.left = `${Math.round((window.innerWidth - size.width) / 2)}px`
    card.style.setProperty('--arrow', '50%')
}

function layout(): void {
    const step = steps[index]
    if (!card || !spot || !step) return
    const node = visibleTarget(step)
    const box = card.getBoundingClientRect()
    const size: Rect = { top: 0, left: 0, width: box.width, height: box.height }

    if (!node) {
        overlay?.classList.add('no-spot')
        spot.style.width = '0px'
        spot.style.height = '0px'
        centerCard(size)
        return
    }

    overlay?.classList.remove('no-spot')
    const bounds = node.getBoundingClientRect()
    const rect: Rect = {
        top: bounds.top - SPOT_PAD,
        left: bounds.left - SPOT_PAD,
        width: bounds.width + SPOT_PAD * 2,
        height: bounds.height + SPOT_PAD * 2
    }
    spot.style.top = `${rect.top}px`
    spot.style.left = `${rect.left}px`
    spot.style.width = `${rect.width}px`
    spot.style.height = `${rect.height}px`

    if (!fitsHorizontally(size.width)) {
        centerCard(size)
        return
    }

    const place = choosePlacement(rect, size, step.place ?? 'bottom')
    const anchor = anchorFor(rect, size, place)
    const top = clamp(anchor.top, EDGE, window.innerHeight - size.height - EDGE)
    const left = clamp(anchor.left, EDGE, window.innerWidth - size.width - EDGE)
    card.dataset.place = place
    card.style.top = `${Math.round(top)}px`
    card.style.left = `${Math.round(left)}px`

    const along =
        place === 'left' || place === 'right'
            ? clamp(rect.top + rect.height / 2 - top, 18, size.height - 18)
            : clamp(rect.left + rect.width / 2 - left, 18, size.width - 18)
    card.style.setProperty('--arrow', `${Math.round(along)}px`)
}

function scheduleLayout(): void {
    settleTimers.forEach(id => window.clearTimeout(id))
    settleTimers = SETTLE_MS.map(delay => window.setTimeout(layout, delay))
    requestAnimationFrame(layout)
}

function pick<T extends HTMLElement = HTMLElement>(selector: string): T {
    const node = card?.querySelector<T>(selector)
    if (!node) throw new Error(`missing tour node ${selector}`)
    return node
}

function renderDots(): void {
    if (!dots) return
    dots.textContent = ''
    steps.forEach((step, i) => {
        dots?.appendChild(
            el('button', {
                class: 'tour-dot',
                'aria-current': i === index,
                'aria-label': t('tour.step', { number: i + 1, title: t(step.title) }),
                onclick: () => goTo(i)
            })
        )
    })
}

function show(next: number): void {
    const target = clamp(next, 0, steps.length - 1)
    const step = steps[target]
    if (!step) return
    const previous = steps[index]
    if (previous && previous !== step) previous.exit?.()
    index = target
    step.enter?.()

    const node = visibleTarget(step)
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest' })

    if (!card) return
    paintStep()
    const forward = pick<HTMLButtonElement>('.tour-next')
    card.classList.remove('enter')
    void card.offsetWidth
    card.classList.add('enter')
    scheduleLayout()
    forward.focus({ preventScroll: true })
}

/** Writes the current step's text, so a locale switch can relabel an open tour in place. */
function paintStep(): void {
    const step = steps[index]
    if (!card || !step) return
    pick('.tour-title').textContent = t(step.title)
    pick('.tour-body').innerHTML = t(step.body)
    pick('.tour-count').textContent = t('tour.count', { number: index + 1, total: steps.length })
    pick('.tour-skip').textContent = t('tour.skip')
    const back = pick<HTMLButtonElement>('.tour-back')
    back.textContent = t('tour.back')
    back.disabled = index === 0
    pick('.tour-next').textContent = t(index === steps.length - 1 ? 'tour.finish' : 'tour.next')
    overlay?.setAttribute('aria-label', t('tour.label'))
    renderDots()
}

function relabel(): void {
    paintStep()
    welcomeLabels.forEach(([node, key]) => {
        node.textContent = t(key)
    })
    welcome?.setAttribute('aria-label', t('tour.start.label'))
}

function watchLocale(): void {
    stopRelabel ??= onLocaleChange(relabel)
}

function unwatchLocale(): void {
    if (overlay || welcome) return
    stopRelabel?.()
    stopRelabel = null
}

function goTo(next: number): void {
    if (next >= steps.length) {
        endTour()
        return
    }
    show(next)
}

function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        endTour()
        return
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        goTo(index + 1)
        return
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        goTo(index - 1)
    }
}

function build(): HTMLElement {
    spot = el('div', { class: 'tour-spot', 'aria-hidden': 'true' })
    dots = el('div', { class: 'tour-dots' })

    card = el(
        'div',
        {
            class: 'tour-card',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'tourTitle'
        },
        [
            el('div', { class: 'tour-arrow', 'aria-hidden': 'true' }),
            el('span', { class: 'tour-count' }),
            el('h2', { class: 'tour-title', id: 'tourTitle' }),
            el('p', { class: 'tour-body' }),
            el('div', { class: 'tour-foot' }, [
                dots,
                el('div', { class: 'tour-actions' }, [
                    el('button', {
                        class: 'btn ghost small tour-skip',
                        onclick: endTour
                    }),
                    el('button', {
                        class: 'btn small tour-back',
                        onclick: () => goTo(index - 1)
                    }),
                    el('button', {
                        class: 'btn primary small tour-next',
                        onclick: () => goTo(index + 1)
                    })
                ])
            ])
        ]
    )

    // The app closes an open drawer on any click outside it; the tour opens drawers
    // on purpose, so its own clicks must never reach that document-level listener.
    return el(
        'div',
        {
            class: 'tour',
            'aria-label': t('tour.label'),
            onclick: (e: MouseEvent) => e.stopPropagation()
        },
        [el('div', { class: 'tour-veil' }), spot, card]
    )
}

export function endTour(): void {
    if (!overlay) return
    /* Fires however the tour ends, so the step reached separates finishing it from
       abandoning it — two events could not, the escape hatch never reports. */
    track('tour.complete', { step: index + 1, steps: steps.length })
    steps[index]?.exit?.()
    settleTimers.forEach(id => window.clearTimeout(id))
    settleTimers = []
    window.removeEventListener('resize', scheduleLayout)
    window.removeEventListener('scroll', scheduleLayout, true)
    document.removeEventListener('keydown', onKey, true)
    overlay.classList.add('leaving')
    const dying = overlay
    window.setTimeout(() => dying.remove(), 220)
    overlay = null
    card = null
    spot = null
    dots = null
    document.body.classList.remove('touring')
    markTourSeen()
    unwatchLocale()
    lastFocus?.focus({ preventScroll: true })
}

function welcomeText<T extends HTMLElement>(node: T, key: MessageKey): T {
    node.textContent = t(key)
    welcomeLabels.push([node, key])
    return node
}

function closeWelcome(): void {
    if (!welcome) return
    const dying = welcome
    welcome = null
    welcomeLabels = []
    unwatchLocale()
    document.removeEventListener('keydown', onWelcomeKey, true)
    document.body.classList.remove('touring')
    dying.classList.add('leaving')
    window.setTimeout(() => dying.remove(), 180)
    markTourSeen()
    lastFocus?.focus({ preventScroll: true })
}

function onWelcomeKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return
    event.preventDefault()
    closeWelcome()
}

function welcomeAction(
    glyph: string,
    title: MessageKey,
    hint: MessageKey,
    action: () => void
): HTMLButtonElement {
    return el(
        'button',
        {
            class: 'welcome-action',
            type: 'button',
            onclick: () => {
                closeWelcome()
                action()
            }
        },
        [
            el('span', { class: 'welcome-action-icon' }, [icon(glyph)]),
            el('span', { class: 'welcome-action-text' }, [
                welcomeText(el('strong'), title),
                welcomeText(el('span'), hint)
            ]),
            el('span', { class: 'welcome-action-chev' }, [icon(IC.chev)])
        ]
    )
}

function buildWelcome(): HTMLElement {
    const card = el(
        'div',
        {
            class: 'welcome-card',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'welcomeTitle',
            'aria-describedby': 'welcomeBody',
            onclick: (event: MouseEvent) => event.stopPropagation()
        },
        [
            welcomeText(el('h1', { id: 'welcomeTitle' }), 'tour.start.title'),
            welcomeText(el('p', { class: 'welcome-body', id: 'welcomeBody' }), 'tour.start.body'),
            el('div', { class: 'welcome-actions' }, [
                welcomeAction(IC.page, 'tour.start.import', 'tour.start.importHint', () =>
                    byId('newBtn').click()
                ),
                welcomeAction(IC.spark, 'tour.start.example', 'tour.start.exampleHint', () =>
                    byId('menuExampleBtn').click()
                ),
                welcomeAction(IC.plus, 'tour.start.blank', 'tour.start.blankHint', () =>
                    byId('menuBlankBtn').click()
                )
            ]),
            el('div', { class: 'welcome-foot' }, [
                welcomeText(
                    el('button', {
                        class: 'welcome-link',
                        type: 'button',
                        onclick: () => {
                            closeWelcome()
                            startTour()
                        }
                    }),
                    'tour.start.showAround'
                ),
                welcomeText(
                    el('button', {
                        class: 'welcome-link welcome-dismiss',
                        type: 'button',
                        onclick: closeWelcome
                    }),
                    'tour.start.skip'
                )
            ])
        ]
    )

    return el('div', { class: 'tour welcome-tour', 'aria-label': t('tour.start.label') }, [
        el('div', { class: 'tour-veil', onclick: closeWelcome }),
        card
    ])
}

function startWelcome(): void {
    if (welcome || overlay) return
    lastFocus = document.activeElement as HTMLElement | null
    welcome = buildWelcome()
    watchLocale()
    document.body.appendChild(welcome)
    document.body.classList.add('touring')
    document.addEventListener('keydown', onWelcomeKey, true)
    window.setTimeout(() => welcome?.classList.add('shown'), 0)
    window.setTimeout(
        () => welcome?.querySelector<HTMLButtonElement>('.welcome-action')?.focus(),
        0
    )
}

export function startTour(): void {
    if (overlay) return
    track('tour.start')
    lastFocus = document.activeElement as HTMLElement | null
    steps = TOUR_STEPS
    index = 0
    overlay = build()
    watchLocale()
    document.body.appendChild(overlay)
    document.body.classList.add('touring')
    window.addEventListener('resize', scheduleLayout)
    window.addEventListener('scroll', scheduleLayout, true)
    document.addEventListener('keydown', onKey, true)
    window.setTimeout(() => overlay?.classList.add('shown'), 0)
    show(0)
}

export function maybeStartTour(): void {
    if (new URLSearchParams(location.search).has('tour')) {
        startTour()
        return
    }
    if (hasSeenTour()) return
    window.setTimeout(startWelcome, 450)
}
