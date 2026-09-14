import { t } from '@/i18n/locale'
import { type MessageKey } from '@/i18n/messages'
import { el } from '@/ui/dom/el'

export type SettingsKey = 'font' | 'size' | 'spacing' | 'pageSize' | 'margin'

export type SegmentOption = { value: string; labelKey: MessageKey }

export type Segment = { labelKey: MessageKey; options: SegmentOption[] }

/** The segmented settings and their options, in the order the UI shows them. */
export const SEGMENTS: Record<SettingsKey, Segment> = {
    font: {
        labelKey: 'app.typeface',
        options: [
            { value: 'serif', labelKey: 'app.fontSerif' },
            { value: 'sans', labelKey: 'app.fontSans' },
            { value: 'mix', labelKey: 'app.fontMix' }
        ]
    },
    size: {
        labelKey: 'app.textSize',
        options: [
            { value: 's', labelKey: 'app.sizeSmall' },
            { value: 'm', labelKey: 'app.sizeMedium' },
            { value: 'l', labelKey: 'app.sizeLarge' }
        ]
    },
    spacing: {
        labelKey: 'app.density',
        options: [
            { value: 'compact', labelKey: 'app.densityCompact' },
            { value: 'normal', labelKey: 'app.densityNormal' },
            { value: 'relaxed', labelKey: 'app.densityRelaxed' }
        ]
    },
    pageSize: {
        labelKey: 'app.pageSize',
        options: [
            { value: 'a4', labelKey: 'app.pageA4' },
            { value: 'letter', labelKey: 'app.pageLetter' }
        ]
    },
    margin: {
        labelKey: 'app.margins',
        options: [
            { value: 'narrow', labelKey: 'app.marginNarrow' },
            { value: 'normal', labelKey: 'app.marginNormal' },
            { value: 'wide', labelKey: 'app.marginWide' }
        ]
    }
}

/** The setting's name in the active locale, e.g. "Typeface". */
export function segmentLabel(key: SettingsKey): string {
    return t(SEGMENTS[key].labelKey)
}

/** The option's label in the active locale, or the raw value when the setting has no such option. */
export function segmentOptionLabel(key: SettingsKey, value: string): string {
    const option = SEGMENTS[key].options.find(candidate => candidate.value === value)
    return option ? t(option.labelKey) : value
}

/**
 * Builds an unwired segmented control. The editor wires it to the store with
 * `wireSegment`; the landing mock hands it its own listener, so this stays free
 * of both — one control, two callers, no second markup to keep in step. Each button
 * carries `data-i18n`, so `translateDom` relabels it on a locale switch.
 */
export function buildSegment(key: SettingsKey): HTMLElement {
    const { options } = SEGMENTS[key]
    return el(
        'div',
        { class: 'seg', 'data-key': key, 'data-values': options.map(o => o.value).join(',') },
        options.map(option =>
            el('button', {
                type: 'button',
                'aria-pressed': 'false',
                'data-i18n': option.labelKey,
                text: t(option.labelKey)
            })
        )
    )
}
