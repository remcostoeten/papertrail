import { buildStamp } from '@/ui/dom/build-info'
import { byId } from '@/ui/dom/el'
import { mountAppMock } from '@/ui/landing/app-mock'
import { runCursorDemo } from '@/ui/landing/cursor-demo'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

/** Contenteditable renders as pre-wrap, so markup indentation would show literally. */
function normalizeEditable() {
    for (const el of document.querySelectorAll<HTMLElement>('.ds-edit')) {
        el.textContent = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    }
}

function pickTemplate(key: string) {
    const sheet = document.querySelector<HTMLElement>('.demo-sheet')
    if (!sheet || sheet.dataset.template === key) return
    sheet.dataset.template = key
    for (const option of document.querySelectorAll<HTMLElement>('.tpl-option')) {
        option.setAttribute('aria-pressed', String(option.dataset.template === key))
    }
    if (reducedMotion.matches) return
    sheet.animate(
        [
            { opacity: 0.4, transform: 'scale(0.992)' },
            { opacity: 1, transform: 'scale(1)' }
        ],
        { duration: 260, easing: 'ease-out' }
    )
}

function wireTyping(onDone: () => void) {
    const sheet = document.querySelector<HTMLElement>('.demo-sheet')
    const target = document.getElementById('demo-profile')
    if (!sheet || !target) return
    const full = (target.textContent ?? '').replace(/\s+/g, ' ').trim()
    target.textContent = full
    if (reducedMotion.matches) return
    const charMs = 14
    let started = false
    let done = false
    let timer = 0
    let shown = 0
    let startedAt = 0

    function finish(natural: boolean) {
        if (done) return
        done = true
        window.clearTimeout(timer)
        if (started) target?.replaceChildren(document.createTextNode(full))
        target?.classList.remove('is-typing')
        if (natural) onDone()
    }

    /* Reveal is scheduled against the wall clock, not per tick, so browser timer
       throttling can only chunk the typing — never stretch its total duration. */
    function step() {
        if (done) return
        const reveal = Math.min(full.length, Math.ceil((performance.now() - startedAt) / charMs))
        if (reveal > shown) {
            shown = reveal
            target?.replaceChildren(document.createTextNode(full.slice(0, shown)))
        }
        if (shown >= full.length) {
            finish(true)
            return
        }
        timer = window.setTimeout(step, 16 + Math.random() * 24)
    }

    sheet.addEventListener('pointerdown', () => finish(false))
    sheet.addEventListener('focusin', () => finish(false))

    const observer = new IntersectionObserver(
        entries => {
            const hit = entries.some(entry => entry.isIntersecting)
            if (!hit || started || done) return
            started = true
            observer.disconnect()
            target.classList.add('is-typing')
            target.replaceChildren()
            timer = window.setTimeout(() => {
                startedAt = performance.now()
                step()
            }, 250)
        },
        { threshold: 0.35 }
    )
    observer.observe(sheet)
}

normalizeEditable()
byId('buildInfo').appendChild(buildStamp())
mountAppMock(pickTemplate)
wireTyping(runCursorDemo)
