// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { STYLES, styleOf } from '@/core/style'
import { defaultResume } from '@/core/state'
import { SECTION_PRESETS, buildSection } from '@/ui/editor/presets'
import { renderPreview } from '@/ui/preview/render-preview'
import type { Resume, SectionType, TemplateKey } from '@/core/types'
import { fixture, withMatrix } from './helpers/fixture'

const TEMPLATES = Object.keys(STYLES) as TemplateKey[]

/** The host ids `renderPreview` and `measureFit` reach for. */
function mountHost(): void {
    document.body.innerHTML =
        '<div id="pageGuides"></div>' +
        '<div id="fitBadge"><span id="fitBadgeText"></span></div>' +
        '<div id="glyphWarning"></div>' +
        '<div id="sheet"></div>'
}

function sheet(): HTMLElement {
    const node = document.getElementById('sheet')
    if (!node) throw new Error('sheet missing')
    return node
}

function sheetText(): string {
    return (sheet().textContent ?? '').replace(/\s+/g, ' ')
}

function everySectionType(): Resume {
    const resume = defaultResume()
    const seen = new Set<SectionType>(resume.sections.map(section => section.type))
    SECTION_PRESETS.forEach(preset => {
        if (seen.has(preset.type)) return
        seen.add(preset.type)
        resume.sections.push(buildSection(preset))
    })
    return resume
}

beforeEach(mountHost)

describe('every template renders the author text', () => {
    /** Values the fixture puts in each section type; all of them must reach the sheet. */
    const EXPECTED = [
        'Sam de Vries',
        'Frontend Developer',
        'sam@example.com',
        'Frontend developer with 6 years',
        'Senior Frontend Developer',
        'Nova Labs',
        'Amsterdam',
        'Present',
        'BSc Computer Science',
        'University of Amsterdam',
        'Dutch',
        'Native',
        'TypeScript'
    ]

    it.each(TEMPLATES)('%s', template => {
        renderPreview(fixture({ template }))
        const text = sheetText()
        EXPECTED.forEach(value => expect(text).toContain(value))
    })
})

describe('no section type renders blank', () => {
    it.each(TEMPLATES)('%s', template => {
        const state = everySectionType()
        state.settings = { ...state.settings, template }
        renderPreview(state)

        const bodies = [...sheet().querySelectorAll('.r-sec-body')]
        expect(bodies.length).toBe(state.sections.length)
        bodies.forEach(node => {
            expect((node.textContent ?? '').trim()).not.toBe('')
        })
    })
})

describe('structure follows the style tokens, not the template key', () => {
    it.each(TEMPLATES)('%s lays out its columns per style.layout', template => {
        renderPreview(fixture({ template }))
        const sidebar = styleOf(template).layout === 'sidebar'
        expect(Boolean(sheet().querySelector('.r-cols'))).toBe(sidebar)
        expect(Boolean(sheet().querySelector('.r-side'))).toBe(sidebar)
    })

    it.each(TEMPLATES)('%s renders tags per style.typesetTags', template => {
        renderPreview(fixture({ template }))
        const typeset = styleOf(template).typesetTags
        expect(Boolean(sheet().querySelector('.r-skills'))).toBe(!typeset)
        expect(Boolean(sheet().querySelector('.r-inline-list'))).toBe(typeset)
    })

    it.each(TEMPLATES)('%s renders entries per style.entryLayout', template => {
        renderPreview(fixture({ template }))
        const layout = styleOf(template).entryLayout
        // Only the compact layout splits the organisation and the role onto separate lines.
        expect(Boolean(sheet().querySelector('.r-role'))).toBe(layout === 'compact')
    })

    it.each(TEMPLATES)('%s places contacts per style.contacts', template => {
        renderPreview(fixture({ template }))
        const placement = styleOf(template).contacts
        const contact = sheet().querySelector('.r-contact')
        expect(contact).not.toBeNull()
        if (placement === 'sidebar') expect(contact?.closest('.r-side')).not.toBeNull()
        else expect(contact?.closest('.r-header')).not.toBeNull()
    })
})

describe('matrix sections', () => {
    it.each(TEMPLATES)('%s pairs every row into the label grid', template => {
        renderPreview(withMatrix(fixture({ template })))
        const grid = sheet().querySelector('.r-matrix')
        expect(grid).not.toBeNull()
        // Four rows, each contributing a label cell and a values cell, so the columns line up.
        expect(grid?.children.length).toBe(8)
        expect(grid?.querySelectorAll('.r-matrix-label').length).toBe(4)
    })

    it('joins values the way the PDF does and keeps the label-less row', () => {
        renderPreview(withMatrix(fixture({ template: 'classic' })))
        const values = [...sheet().querySelectorAll('.r-matrix-values')].map(node =>
            (node.textContent ?? '').trim()
        )
        expect(values[0]).toBe('TypeScript · React · Next.js · CSS')
        expect(values[3]).toBe('Accessibility · Performance')

        const labels = [...sheet().querySelectorAll('.r-matrix-label')].map(
            node => node.textContent
        )
        expect(labels[3]).toBe('')
    })
})
