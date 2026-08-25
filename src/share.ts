import { startAnalytics, track } from '@/analytics/track'
import { byId, el } from '@/ui/dom/el'
import { isBusy, withButtonStatus } from '@/ui/dom/button-status'
import { COPY_PARAM } from '@/core/constants'
import { migrate } from '@/core/state'
import { renderPreview } from '@/ui/preview/render-preview'
import { fileNameFor } from '@/pdf/photo'
import { downloadPdf, renderPdf } from '@/pdf/render-pdf'
import { inlineText } from '@/shared/sanitize'
import { trackShareEvent } from '@/storage/share-events'
import { contactBar } from '@/ui/share/contacts'
import { wireShareToolbar } from '@/ui/share/toolbar'
import { showTransient } from '@/ui/dom/motion'
import type { Resume } from '@/core/types'

type SharedResume = {
    name: string
    updated: number
    data: Resume
}

function tokenFromLocation(): string {
    return /^\/s\/([^/]+)/.exec(window.location.pathname)?.[1] ?? ''
}

function fail(message: string): void {
    const node = byId('shareMessage')
    node.setAttribute('role', 'alert')
    node.setAttribute('aria-live', 'assertive')
    node.textContent = message
}

/** The sheet renders with the editor's affordances baked in; a reader should see none of them. */
function stripEditAffordance(): void {
    byId('sheet')
        .querySelectorAll('.r-edit')
        .forEach(node => {
            node.classList.remove('r-edit')
            node.removeAttribute('title')
        })
}

function draw(state: Resume): void {
    renderPreview(state)
    stripEditAffordance()
}

function downloader(shared: SharedResume, state: Resume, token: string): () => void {
    const button = byId<HTMLButtonElement>('pdfBtn')
    button.hidden = false

    return () => {
        if (isBusy(button)) return
        const name = shared.name || inlineText(state.personal.name) || 'resume'

        void withButtonStatus(button, async () => {
            downloadPdf(await renderPdf(state, name), fileNameFor(name))
            trackShareEvent(token, 'download')
            track('share.download')
        }).catch((e: Error) => {
            byId('shareState').textContent = `PDF export failed: ${e.message}`
        })
    }
}

/** Sends the reader to the editor, which asks for a sign-in and then adds the resume to their library. */
function wireCopy(token: string): void {
    const button = byId<HTMLButtonElement>('copyBtn')
    button.hidden = false
    button.addEventListener('click', () => {
        trackShareEvent(token, 'copy')
        track('share.copy')
        window.location.assign(`/app?${COPY_PARAM}=${encodeURIComponent(token)}`)
    })
}

/** The page guides are pixel offsets derived from the sheet's width, so a rotation or a
 *  window resize leaves them pointing at the wrong lines until the sheet is laid out again. */
function wireReflow(state: Resume): void {
    let timer: number | undefined
    window.addEventListener('resize', () => {
        if (timer) clearTimeout(timer)
        timer = window.setTimeout(() => draw(state), 150)
    })
}

function wireHeader(shared: SharedResume, state: Resume): void {
    document.title = `${shared.name || 'Resume'} · Papertrail`
    byId('shareName').textContent = shared.name

    const who = inlineText(state.personal.name).trim()
    const role = inlineText(state.personal.title).trim()
    const heading = byId('shareHeading')
    heading.appendChild(el('h1', { class: 'share-title', text: who || shared.name || 'Resume' }))
    if (role) heading.appendChild(el('p', { class: 'share-subtitle', text: role }))
    const contacts = contactBar(state.personal)
    if (contacts) heading.appendChild(contacts)
    showTransient(heading)

    byId('shareState').textContent = `Shared ${new Date(shared.updated).toLocaleDateString()}`
}

async function show(): Promise<void> {
    startAnalytics('share')
    const token = tokenFromLocation()
    if (!token) {
        fail('This link is missing its token.')
        return
    }

    const response = await fetch(`/api/shared/${encodeURIComponent(token)}`)
    if (!response.ok) {
        fail('This link has been turned off, or it never existed.')
        return
    }

    const shared = (await response.json()) as SharedResume
    const state = migrate(shared.data)

    wireHeader(shared, state)
    // The placeholder leaves without a transition so it is out of the flow before the
    // résumé arrives — otherwise the two overlap in the stage and the sheet jumps.
    byId('shareMessage').hidden = true
    showTransient(byId('shareSheetWrap'))

    draw(state)
    wireCopy(token)
    wireReflow(state)

    const download = downloader(shared, state, token)
    byId('pdfBtn').addEventListener('click', download)
    wireShareToolbar(state, download)
    window.addEventListener(
        'beforeprint',
        () => {
            trackShareEvent(token, 'print')
            track('share.print')
        },
        { once: true }
    )
}

void show().catch(() => fail('Could not load this resume.'))
