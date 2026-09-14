import { refreshAll } from '@/app/refresh'
import { getState, persist } from '@/app/store'
import { SPACING, spacingScale } from '@/core/constants'
import type {
    MarginKey,
    MarginValue,
    Resume,
    Settings,
    SizeKey,
    SpacingKey,
    SpacingValue
} from '@/core/types'
import { buildPdfDoc } from '@/pdf/build-doc'
import { createFontSet } from '@/pdf/fonts'
import type { FontSet } from '@/pdf/fonts'
import { MARGIN_MM_RANGE, marginFromMm, marginMm } from '@/pdf/page'
import { el } from '@/ui/dom/el'
import { IC, icon } from '@/ui/dom/icons'
import { hideTransient, showTransient } from '@/ui/dom/motion'
import { plural, t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'

export type Candidate = {
    label: string
    apply(settings: Settings): Settings
}

export type EvaluatedCandidate = {
    candidate: Candidate
    pages: number
}

const SIZE_LABEL: Record<Exclude<SizeKey, 'l'>, MessageKey> = {
    s: 'editor.tighten.smallText',
    m: 'editor.tighten.mediumText'
}
const MARGIN_LABEL: Record<Exclude<MarginKey, 'wide'>, MessageKey> = {
    narrow: 'editor.tighten.narrowMargins',
    normal: 'editor.tighten.normalMargins'
}
const SIZE_DOWN: Record<SizeKey, Exclude<SizeKey, 'l'> | null> = { l: 'm', m: 's', s: null }
const SPACING_DOWN: Record<SpacingKey, SpacingKey | null> = {
    relaxed: 'normal',
    normal: 'compact',
    compact: null
}
const MARGIN_DOWN: Record<MarginKey, Exclude<MarginKey, 'wide'> | null> = {
    wide: 'normal',
    normal: 'narrow',
    narrow: null
}

function spacingBucket(spacing: SpacingValue): SpacingKey {
    const scale = spacingScale(spacing)
    if (scale <= (SPACING.compact + SPACING.normal) / 2) return 'compact'
    if (scale <= (SPACING.normal + SPACING.relaxed) / 2) return 'normal'
    return 'relaxed'
}

function marginBucket(margin: MarginValue): MarginKey {
    const mm = marginMm(margin)
    const narrowMm = marginMm('narrow')
    const normalMm = marginMm('normal')
    const wideMm = marginMm('wide')
    if (mm <= (narrowMm + normalMm) / 2) return 'narrow'
    if (mm <= (normalMm + wideMm) / 2) return 'normal'
    return 'wide'
}

function layoutKey(settings: Settings): string {
    return [
        settings.template,
        settings.size,
        spacingScale(settings.spacing).toFixed(3),
        marginMm(settings.margin)
    ].join('|')
}

function withSettings(partial: Partial<Settings>): (settings: Settings) => Settings {
    return settings => ({ ...settings, ...partial })
}

function pushIfChanged(
    out: Candidate[],
    seen: Set<string>,
    base: Settings,
    label: string,
    partial: Partial<Settings>
): void {
    const apply = withSettings(partial)
    const key = layoutKey(apply(base))
    if (key === layoutKey(base) || seen.has(key)) return
    seen.add(key)
    out.push({ label, apply })
}

function buildGroups(state: Resume): { singles: Candidate[]; combos: Candidate[] } {
    const settings = state.settings
    const seen = new Set<string>([layoutKey(settings)])
    const singles: Candidate[] = []

    const spacingBelow = SPACING_DOWN[spacingBucket(settings.spacing)]
    if (spacingBelow) {
        pushIfChanged(
            singles,
            seen,
            settings,
            t(
                spacingBelow === 'compact'
                    ? 'editor.tighten.compactSpacing'
                    : 'editor.tighten.denserSpacing'
            ),
            { spacing: spacingBelow }
        )
    }
    pushIfChanged(singles, seen, settings, t('editor.tighten.compactSpacing'), {
        spacing: 'compact'
    })

    const marginBelow = MARGIN_DOWN[marginBucket(settings.margin)]
    if (marginBelow) {
        pushIfChanged(singles, seen, settings, t(MARGIN_LABEL[marginBelow]), {
            margin: marginBelow
        })
    }
    pushIfChanged(singles, seen, settings, t('editor.tighten.narrowestMargins'), {
        margin: marginFromMm(MARGIN_MM_RANGE.min)
    })

    const sizeBelow = SIZE_DOWN[settings.size]
    if (sizeBelow) {
        pushIfChanged(singles, seen, settings, t(SIZE_LABEL[sizeBelow]), { size: sizeBelow })
    }

    if (settings.template !== 'compact') {
        pushIfChanged(singles, seen, settings, t('editor.tighten.compactTemplate'), {
            template: 'compact'
        })
    }

    const combos: Candidate[] = []
    pushIfChanged(combos, seen, settings, t('editor.tighten.denserNarrower'), {
        spacing: spacingBelow ?? 'compact',
        margin: marginBelow ?? marginFromMm(MARGIN_MM_RANGE.min)
    })
    pushIfChanged(combos, seen, settings, t('editor.tighten.compactNarrowest'), {
        spacing: 'compact',
        margin: marginFromMm(MARGIN_MM_RANGE.min)
    })
    if (settings.template !== 'compact') {
        pushIfChanged(combos, seen, settings, t('editor.tighten.compactTemplateSpacing'), {
            template: 'compact',
            spacing: 'compact'
        })
    }

    return { singles, combos }
}

/** Ordered, deduplicated settings tweaks that would shrink the layout, singles before combos. */
export function tightenCandidates(state: Resume): Candidate[] {
    const { singles, combos } = buildGroups(state)
    return [...singles, ...combos]
}

/**
 * Runs the real PDF engine for each candidate to get its exact page count. Every
 * single-change candidate is always evaluated; combos are skipped once a single-change
 * candidate already reaches one page, and evaluation of further combos stops as soon as
 * one of them does too.
 */
export function evaluateCandidates(state: Resume, fonts: FontSet): EvaluatedCandidate[] {
    const { singles, combos } = buildGroups(state)
    const results: EvaluatedCandidate[] = []
    let reachedOne = false

    singles.forEach(candidate => {
        const next: Resume = { ...state, settings: candidate.apply(state.settings) }
        const pages = buildPdfDoc(next, null, fonts).pages.length
        if (pages <= 1) reachedOne = true
        results.push({ candidate, pages })
    })

    for (const candidate of combos) {
        if (reachedOne) break
        const next: Resume = { ...state, settings: candidate.apply(state.settings) }
        const pages = buildPdfDoc(next, null, fonts).pages.length
        if (pages <= 1) reachedOne = true
        results.push({ candidate, pages })
    }

    return results
}

let closeOpenMenu: (() => void) | null = null

function closePopover(): void {
    if (closeOpenMenu) closeOpenMenu()
    closeOpenMenu = null
}

function pagesLabel(pages: number): string {
    return plural(Math.max(1, pages), 'editor.fit.page', 'editor.fit.pagesPlain')
}

function optionRow(entry: EvaluatedCandidate): HTMLElement {
    const fits = entry.pages <= 1
    return el(
        'button',
        {
            type: 'button',
            class: 'tighten-option',
            role: 'menuitem',
            'data-fits': String(fits),
            onclick: () => {
                Object.assign(getState().settings, entry.candidate.apply(getState().settings))
                persist()
                refreshAll()
                closePopover()
            }
        },
        [
            el('span', { class: 'tighten-option-mark' }, [fits ? icon(IC.check) : null]),
            el('span', { class: 'tighten-option-label', text: entry.candidate.label }),
            el('span', { class: 'tighten-option-pages', text: `→ ${pagesLabel(entry.pages)}` })
        ]
    )
}

function buildMenu(evaluated: EvaluatedCandidate[]): HTMLElement {
    const fits = evaluated.filter(entry => entry.pages <= 1)
    const rest = evaluated.filter(entry => entry.pages > 1)
    return el('div', { class: 'tighten-menu', role: 'menu' }, [
        ...fits.map(optionRow),
        ...rest.map(optionRow)
    ])
}

/**
 * Mounts (or updates) the "Fit to one page" control in `#tightenOffer`. No-op when that
 * container isn't in the document, e.g. the read-only share page.
 */
export function renderTightenOffer(state: Resume, pages: number): void {
    const node = document.getElementById('tightenOffer')
    if (!node) return
    const container = node

    closePopover()
    container.innerHTML = ''

    if (pages <= 1) {
        container.hidden = true
        return
    }
    container.hidden = false

    const button = el(
        'button',
        {
            type: 'button',
            class: 'tighten-btn',
            'aria-haspopup': 'true',
            'aria-expanded': 'false',
            onclick: () => toggle()
        },
        [el('span', { text: t('editor.fit.offer') }), icon(IC.down)]
    )
    container.appendChild(button)

    function toggle(): void {
        if (closeOpenMenu) {
            closePopover()
            return
        }

        const evaluated = evaluateCandidates(state, createFontSet())
        if (!evaluated.length) return

        const menu = buildMenu(evaluated)
        menu.hidden = true
        container.appendChild(menu)
        showTransient(menu)
        button.setAttribute('aria-expanded', 'true')

        function onKeydown(e: KeyboardEvent): void {
            if (e.key === 'Escape') closePopover()
        }
        function onOutside(e: MouseEvent): void {
            if (!container.contains(e.target as Node)) closePopover()
        }
        document.addEventListener('keydown', onKeydown)
        document.addEventListener('mousedown', onOutside)

        closeOpenMenu = () => {
            hideTransient(menu, () => menu.remove())
            button.setAttribute('aria-expanded', 'false')
            document.removeEventListener('keydown', onKeydown)
            document.removeEventListener('mousedown', onOutside)
        }
    }
}
