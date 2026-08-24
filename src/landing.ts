import '@/styles/landing.css'
import { mountAppMock } from '@/ui/landing/app-mock'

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

function wireTyping() {
    const sheet = document.querySelector<HTMLElement>('.demo-sheet')
    const target = document.getElementById('demo-profile')
    if (!sheet || !target) return
    const full = (target.textContent ?? '').replace(/\s+/g, ' ').trim()
    target.textContent = full
    if (reducedMotion.matches) return
    let started = false
    let done = false
    let timer = 0
    let shown = 0

    function finish() {
        if (done) return
        done = true
        window.clearTimeout(timer)
        if (started) target?.replaceChildren(document.createTextNode(full))
        target?.classList.remove('is-typing')
    }

    function step() {
        if (done) return
        shown += 1
        target?.replaceChildren(document.createTextNode(full.slice(0, shown)))
        if (shown >= full.length) {
            finish()
            return
        }
        timer = window.setTimeout(step, 12 + Math.random() * 36)
    }

    sheet.addEventListener('pointerdown', finish)
    sheet.addEventListener('focusin', finish)

    const observer = new IntersectionObserver(
        entries => {
            const hit = entries.some(entry => entry.isIntersecting)
            if (!hit || started || done) return
            started = true
            observer.disconnect()
            target.classList.add('is-typing')
            target.replaceChildren()
            timer = window.setTimeout(step, 350)
        },
        { threshold: 0.35 }
    )
    observer.observe(sheet)
}

mountAppMock(pickTemplate)
normalizeEditable()
wireTyping()
