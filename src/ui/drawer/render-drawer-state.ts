import { getState, persist } from '@/app/store'
import { ACCENTS, SPACING_RANGE, TEMPLATES, spacingScale } from '@/core/constants'
import { byId, el } from '@/ui/dom/el'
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

export type SettingsKey = 'font' | 'size' | 'spacing' | 'pageSize' | 'margin'

type SegmentOption = { value: string; label: string }

/** The segmented settings and their options, in the order the UI shows them. */
export const SEGMENTS: Record<SettingsKey, { label: string; options: SegmentOption[] }> = {
    font: {
        label: 'Typeface',
        options: [
            { value: 'serif', label: 'Serif' },
            { value: 'sans', label: 'Sans' },
            { value: 'mix', label: 'Mixed' }
        ]
    },
    size: {
        label: 'Text size',
        options: [
            { value: 's', label: 'Small' },
            { value: 'm', label: 'Medium' },
            { value: 'l', label: 'Large' }
        ]
    },
    spacing: {
        label: 'Density',
        options: [
            { value: 'compact', label: 'Compact' },
            { value: 'normal', label: 'Normal' },
            { value: 'relaxed', label: 'Relaxed' }
        ]
    },
    pageSize: {
        label: 'Page size',
        options: [
            { value: 'a4', label: 'A4' },
            { value: 'letter', label: 'US Letter' }
        ]
    },
    margin: {
        label: 'Margins',
        options: [
            { value: 'narrow', label: 'Narrow' },
            { value: 'normal', label: 'Normal' },
            { value: 'wide', label: 'Wide' }
        ]
    }
}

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
        return (
            TEMPLATES.find(tpl => tpl.key === (settings.template || 'classic'))?.label ?? 'Classic'
        )
    }
    if (key === 'accent') return settings.accent.toUpperCase()
    if (key === 'margin') return `${marginMm(settings.margin)} mm`
    if (key === 'spacing' && typeof settings.spacing === 'number') {
        return SLIDERS.spacing.format(spacingScale(settings.spacing))
    }
    const current = String(settings[key])
    return SEGMENTS[key].options.find(option => option.value === current)?.label ?? current
}

export function mountTemplateGrid(grid: HTMLElement): void {
    TEMPLATES.forEach(tpl => {
        const thumb = el('div', { class: 'tpl-thumb' })
        tpl.thumb.forEach(spec => {
            const isAcc = spec.startsWith('acc ')
            const bar = el('i', { class: isAcc ? 'acc' : '' })
            bar.style.cssText += isAcc ? spec.slice(4) : spec
            thumb.appendChild(bar)
        })

        const button = el(
            'button',
            {
                class: 'tpl-option',
                'aria-pressed': 'false',
                onclick: () => {
                    getState().settings.template = tpl.key
                    applySetting()
                }
            },
            [
                thumb,
                el('span', { text: tpl.label }),
                tpl.hint ? el('em', { class: 'tpl-hint', text: tpl.hint.badge }) : null
            ]
        )
        if (tpl.hint) button.setAttribute('data-tip', tpl.hint.reason)
        button.dataset.tpl = tpl.key
        grid.appendChild(button)
    })
}

export function mountSwatches(wrap: HTMLElement): void {
    ACCENTS.forEach(color => {
        const button = el('button', {
            class: 'swatch',
            'aria-label': `Accent ${color}`,
            'aria-pressed': 'false',
            onclick: () => {
                getState().settings.accent = color
                applySetting()
            }
        })
        button.style.background = color
        button.dataset.color = color
        wrap.appendChild(button)
    })

    const custom = el('input', {
        type: 'color',
        class: 'swatch',
        'aria-label': 'Custom accent color',
        'aria-pressed': 'false',
        oninput: (e: Event) => {
            getState().settings.accent = (e.target as HTMLInputElement).value
            applySetting()
        }
    })
    wrap.appendChild(custom)
}

/** Builds an unwired segmented control; call `wireSegment` once it is in the document. */
export function buildSegment(key: SettingsKey): HTMLElement {
    const { options } = SEGMENTS[key]
    const seg = el(
        'div',
        { class: 'seg', 'data-key': key, 'data-values': options.map(o => o.value).join(',') },
        options.map(option =>
            el('button', { type: 'button', 'aria-pressed': 'false', text: option.label })
        )
    )
    return seg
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
    label: string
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
        label: 'Density',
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
        label: 'Margins',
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
        'aria-label': `${spec.label}, fine adjustment`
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
        const active =
            key === 'margin'
                ? marginMm(value as MarginValue) === marginMm(settings.margin)
                : key === 'spacing'
                  ? Math.abs(spacingScale(value as SpacingKey) - spacingScale(settings.spacing)) <
                    0.005
                  : value === settings[key]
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
