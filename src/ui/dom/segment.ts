import { el } from '@/ui/dom/el'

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

/**
 * Builds an unwired segmented control. The editor wires it to the store with
 * `wireSegment`; the landing mock hands it its own listener, so this stays free
 * of both — one control, two callers, no second markup to keep in step.
 */
export function buildSegment(key: SettingsKey): HTMLElement {
    const { options } = SEGMENTS[key]
    return el(
        'div',
        { class: 'seg', 'data-key': key, 'data-values': options.map(o => o.value).join(',') },
        options.map(option =>
            el('button', { type: 'button', 'aria-pressed': 'false', text: option.label })
        )
    )
}
