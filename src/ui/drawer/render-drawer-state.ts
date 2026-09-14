import { track } from '@/analytics/track'
import { getState, persist } from '@/app/store'
import { ACCENTS, SPACING_RANGE, TEMPLATES, spacingScale } from '@/core/constants'
import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { byId, el } from '@/ui/dom/el'
import { SEGMENTS, segmentOptionLabel, type SettingsKey } from '@/ui/dom/segment'
import { swatchButton, swatchLabel } from '@/ui/dom/swatch'
import { templateLabel, templateOption } from '@/ui/dom/template-option'
import { refreshPreview } from '@/app/refresh'
import { MARGIN_MM_RANGE, marginFromMm, marginMm } from '@/pdf/page'
import type {
    FontKey,
    MarginValue,
    PageSizeKey,
    Resume,
    Settings,
    SizeKey,
    SpacingKey
} from '@/core/types'

const SETTINGS_KEYS = Object.keys(SEGMENTS) as SettingsKey[]

function isSettingsKey(value: string | undefined): value is SettingsKey {
    return SETTINGS_KEYS.includes(value as SettingsKey)
}

function isSliderKey(value: string | undefined): value is SliderKey {
    return value === 'spacing' || value === 'margin'
}

function all<T extends HTMLElement>(selector: string): T[] {
    return Array.from(document.querySelectorAll<T>(selector))
}

function applySetting(): void {
    refreshPreview()
    renderDrawerState(getState())
    persist()
}

function segmentValues(seg: HTMLElement): string[] {
    return (seg.dataset.values ?? '').split(',')
}

function assignSetting(settings: Settings, key: SettingsKey, value: string): void {
    if (key === 'font') settings.font = value as FontKey
    else if (key === 'size') settings.size = value as SizeKey
    else if (key === 'spacing') settings.spacing = value as SpacingKey
    else if (key === 'pageSize') settings.pageSize = value as PageSizeKey
    else settings.margin = value as MarginValue
}

/** The human label for a setting's current value, for tooltips and summaries. */
export function settingLabel(settings: Settings, key: SettingsKey | 'template' | 'accent'): string {
    if (key === 'template') {
        return templateLabel(settings.template || 'classic')
    }
    if (key === 'accent') return settings.accent.toUpperCase()
    if (key === 'margin') return `${marginMm(settings.margin)} mm`
    if (key === 'spacing' && typeof settings.spacing === 'number') {
        return SLIDERS.spacing.format(spacingScale(settings.spacing))
    }
    return segmentOptionLabel(key, String(settings[key]))
}

export function mountTemplateGrid(grid: HTMLElement): void {
    TEMPLATES.forEach(tpl => {
        grid.appendChild(
            templateOption(tpl, () => {
                getState().settings.template = tpl.key
                applySetting()
                track('template.change', { template: tpl.key })
            })
        )
    })
}

export function mountSwatches(wrap: HTMLElement): void {
    ACCENTS.forEach(color => {
        wrap.appendChild(
            swatchButton(color, () => {
                getState().settings.accent = color
                applySetting()
            })
        )
    })

    const custom = el('input', {
        type: 'color',
        class: 'swatch',
        'aria-label': t('app.customAccent'),
        'data-i18n-attr': 'aria-label:app.customAccent',
        'aria-pressed': 'false',
        oninput: (e: Event) => {
            getState().settings.accent = (e.target as HTMLInputElement).value
            applySetting()
        }
    })
    wrap.appendChild(custom)
}

export function wireSegment(seg: HTMLElement): void {
    const key = seg.dataset.key
    if (!isSettingsKey(key)) return
    const values = segmentValues(seg)
    Array.from(seg.children).forEach((child, i) => {
        child.addEventListener('click', () => {
            const value = values[i]
            if (value === undefined) return
            assignSetting(getState().settings, key, value)
            applySetting()
        })
    })
}

type Slider = {
    fineKey: MessageKey
    min: number
    max: number
    step: number
    read: (settings: Settings) => number
    write: (settings: Settings, value: number) => void
    format: (value: number) => string
}

/** The free-form counterparts to the density and margin presets. */
export const SLIDERS: Record<SliderKey, Slider> = {
    spacing: {
        fineKey: 'app.densityFine',
        min: SPACING_RANGE.min,
        max: SPACING_RANGE.max,
        step: SPACING_RANGE.step,
        read: settings => spacingScale(settings.spacing),
        write: (settings, value) => {
            settings.spacing = value
        },
        format: value => `${Math.round(value * 100)}%`
    },
    margin: {
        fineKey: 'app.marginsFine',
        min: MARGIN_MM_RANGE.min,
        max: MARGIN_MM_RANGE.max,
        step: 1,
        read: settings => marginMm(settings.margin),
        write: (settings, value) => {
            settings.margin = marginFromMm(value)
        },
        format: value => `${Math.round(value)} mm`
    }
}

export type SliderKey = 'spacing' | 'margin'

/** Builds an unwired slider; call `wireSlider` once it is in the document. */
export function buildSlider(key: SliderKey): HTMLElement {
    const spec = SLIDERS[key]
    const input = el('input', {
        type: 'range',
        min: String(spec.min),
        max: String(spec.max),
        step: String(spec.step),
        'aria-label': t(spec.fineKey),
        'data-i18n-attr': `aria-label:${spec.fineKey}`
    })
    const row = el('div', { class: 'range-row' }, [input, el('output', { class: 'range-value' })])
    row.dataset.slider = key
    return row
}

export function wireSlider(row: HTMLElement): void {
    const key = row.dataset.slider
    if (!isSliderKey(key)) return
    const input = row.querySelector('input')
    if (!input) return
    input.addEventListener('input', () => {
        SLIDERS[key].write(getState().settings, Number(input.value))
        refreshPreview()
        renderDrawerState(getState())
    })
    input.addEventListener('change', persist)
}

function renderSlider(row: HTMLElement, settings: Settings): void {
    const key = row.dataset.slider
    if (!isSliderKey(key)) return
    const spec = SLIDERS[key]
    const value = spec.read(settings)
    const input = row.querySelector('input')
    if (input && document.activeElement !== input) input.value = String(value)
    const output = row.querySelector('output')
    if (output) output.textContent = spec.format(value)
}

function renderSegment(seg: HTMLElement, settings: Settings): void {
    const key = seg.dataset.key
    if (!isSettingsKey(key)) return
    const values = segmentValues(seg)
    Array.from(seg.children).forEach((child, i) => {
        const value = values[i]
        let active = value === settings[key]
        if (key === 'margin') active = marginMm(value as MarginValue) === marginMm(settings.margin)
        else if (key === 'spacing')
            active =
                Math.abs(spacingScale(value as SpacingKey) - spacingScale(settings.spacing)) < 0.005
        child.setAttribute('aria-pressed', String(active))
    })
}

/** Syncs every appearance control in the document — drawer and toolbar alike — to the state. */
export function renderDrawerState(state: Resume): void {
    const template = state.settings.template || 'classic'
    all('.tpl-option').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.tpl === template))
    })

    const accentLower = state.settings.accent.toLowerCase()
    const isPreset = ACCENTS.some(c => c.toLowerCase() === accentLower)
    all('button.swatch').forEach(button => {
        button.setAttribute('aria-label', swatchLabel(button.dataset.color ?? ''))
        button.setAttribute(
            'aria-pressed',
            String((button.dataset.color ?? '').toLowerCase() === accentLower)
        )
    })
    all<HTMLInputElement>('input.swatch').forEach(input => {
        input.setAttribute('aria-pressed', String(!isPreset))
        if (!isPreset && /^#[0-9a-f]{6}$/i.test(state.settings.accent)) {
            input.value = state.settings.accent
        }
    })

    all('.seg[data-key]').forEach(seg => renderSegment(seg, state.settings))
    all('.range-row[data-slider]').forEach(row => renderSlider(row, state.settings))

    const lang = document.getElementById('langInput') as HTMLInputElement | null
    if (lang && lang.value !== state.settings.lang) lang.value = state.settings.lang
}

export function wireDrawerControls(): void {
    mountTemplateGrid(byId('tplGrid'))
    mountSwatches(byId('swatches'))
    all('#drawer .seg[data-key]').forEach(wireSegment)
    all('#drawer .range-row[data-slider]').forEach(wireSlider)

    byId('langInput').addEventListener('input', e => {
        const value = (e.target as HTMLInputElement).value.trim()
        getState().settings.lang = value || 'en'
        refreshPreview()
        persist()
    })
}
