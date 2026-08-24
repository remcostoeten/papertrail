import type { TemplateKey } from '@/core/types'

export type LayoutKey = 'flow' | 'sidebar' | 'ledger'
export type PaintKey = 'accent' | 'ink' | 'hairline'
export type ContactPlacement = 'inline' | 'aside' | 'sidebar'
export type EntryLayout = 'role-first' | 'org-first' | 'compact'

/**
 * Every way one template differs from another, as data. Multipliers are in `em`
 * unless the name says otherwise; both renderers read this record rather than
 * testing the template key.
 */
export type Style = {
    /** How sections are placed on the page: one flow, a sidebar pair, or a label gutter. */
    layout: LayoutKey
    headingAccent: boolean
    linkAccent: boolean
    nameAccent: boolean
    nameScale: number
    headAlign: 'left' | 'center'
    titleGap: number
    titleMuted: boolean
    titleStrong: boolean
    contacts: ContactPlacement
    contactGap: number
    contactInk: boolean
    /** Fraction of the content width the header text block occupies. */
    headerSplit: number
    /** Fraction of the content width the `aside` contact column occupies. */
    headerAsideWidth: number
    headerRule: 'none' | 'accent' | 'hairline'
    headerRuleGap: number
    /** Whether the gap above the header rule scales with the spacing setting. */
    headerRuleSpaced: boolean
    headerRuleWeight: number
    headingScale: number
    headingTracking: number
    headingBold: boolean
    headingAfter: number
    ruleGap: number
    ruleWeight: number
    ruleColor: PaintKey
    sectionGap: number
    entryLayout: EntryLayout
    entryGap: number
    /** Sets tag lists as running text instead of accent chips. */
    typesetTags: boolean
    /** Reads headed tables as labelled lists, one line per row, so parsers never split a row. */
    flattenTables: boolean
    /** Whether the photo is placed at all; a parser-first template leaves it off. */
    photo: boolean
    chipFill: 'tint' | 'white'
    descGap: number
    descScale: number
    /** Gutter between a matrix row's label and its values. */
    matrixGap: number
    /** Ceiling on the label column, as a fraction of the section width. */
    matrixLabelMax: number
    matrixRowGap: number
}

const BASE: Style = {
    layout: 'flow',
    headingAccent: true,
    linkAccent: true,
    nameAccent: true,
    nameScale: 2.1,
    headAlign: 'left',
    titleGap: 0.2,
    titleMuted: true,
    titleStrong: false,
    contacts: 'inline',
    contactGap: 0.6,
    contactInk: false,
    headerSplit: 1,
    headerAsideWidth: 0,
    headerRule: 'none',
    headerRuleGap: 0,
    headerRuleSpaced: false,
    headerRuleWeight: 0,
    headingScale: 0.78,
    headingTracking: 0.13,
    headingBold: true,
    headingAfter: 0.7,
    ruleGap: 0.35,
    ruleWeight: 1.5,
    ruleColor: 'accent',
    sectionGap: 1.6,
    entryLayout: 'role-first',
    entryGap: 0.9,
    typesetTags: false,
    flattenTables: false,
    photo: true,
    chipFill: 'tint',
    descGap: 0.3,
    descScale: 0.92,
    matrixGap: 0.9,
    matrixLabelMax: 0.34,
    matrixRowGap: 0.35
}

export const STYLES: Record<TemplateKey, Style> = {
    classic: { ...BASE },
    split: {
        ...BASE,
        layout: 'sidebar',
        contacts: 'sidebar',
        chipFill: 'white'
    },
    ledger: {
        ...BASE,
        layout: 'ledger',
        nameScale: 2.35,
        headerRule: 'accent',
        headerRuleGap: 0.8,
        headerRuleSpaced: true,
        headerRuleWeight: 3,
        headingScale: 0.7,
        headingTracking: 0.17,
        headingAfter: 0.55,
        sectionGap: 1.8,
        entryGap: 1,
        matrixLabelMax: 0.3
    },
    plain: {
        ...BASE,
        headingAccent: false,
        linkAccent: false,
        nameAccent: false,
        nameScale: 1.85,
        titleGap: 0.1,
        contactGap: 0.45,
        headingScale: 0.72,
        headingTracking: 0.08,
        headingAfter: 0.5,
        ruleGap: 0.2,
        ruleWeight: 0.8,
        ruleColor: 'ink',
        sectionGap: 1.35,
        entryGap: 0.75,
        typesetTags: true,
        flattenTables: true,
        photo: false
    },
    latex: {
        ...BASE,
        headingAccent: false,
        linkAccent: false,
        nameAccent: false,
        nameScale: 1.55,
        titleGap: 0.1,
        titleMuted: false,
        contacts: 'aside',
        contactInk: true,
        headerSplit: 0.58,
        headerAsideWidth: 0.42,
        headerRule: 'hairline',
        headerRuleGap: 0.65,
        headerRuleWeight: 0.8,
        headingScale: 0.95,
        headingTracking: 0.04,
        headingBold: false,
        headingAfter: 0.45,
        ruleGap: 0.12,
        ruleWeight: 0.8,
        ruleColor: 'ink',
        entryLayout: 'org-first',
        entryGap: 0.75,
        typesetTags: true,
        descGap: 0.1,
        descScale: 0.95,
        matrixGap: 0.7,
        matrixRowGap: 0.25
    },
    compact: {
        ...BASE,
        nameAccent: false,
        nameScale: 1.7,
        headAlign: 'center',
        titleGap: 0.1,
        titleMuted: false,
        titleStrong: true,
        contactGap: 0.35,
        contactInk: true,
        headerRule: 'hairline',
        headerRuleGap: 0.5,
        headerRuleWeight: 0.8,
        headingScale: 0.72,
        headingTracking: 0.16,
        headingAfter: 0.4,
        ruleGap: 0.25,
        ruleWeight: 0.8,
        ruleColor: 'hairline',
        sectionGap: 1.05,
        entryLayout: 'compact',
        entryGap: 0.7,
        typesetTags: true,
        descGap: 0.1,
        matrixGap: 0.7,
        matrixRowGap: 0.25
    }
}

export function styleOf(template: TemplateKey | undefined): Style {
    return STYLES[template ?? 'classic'] ?? STYLES.classic
}
