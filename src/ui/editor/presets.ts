import { uid } from '@/shared/uid'
import type { Section, SectionType } from '@/core/types'

export type SectionPreset = {
    label: string
    type: SectionType
    title: string
    /** Overrides the entry field labels, so "Certifications" asks for an issuer. */
    hint?: string
    /** Column headings for a matrix preset. Absent or empty keeps it a labelled list. */
    columns?: string[]
}

/**
 * The section types a resume is built from. Everything past the first row reuses the
 * `custom` entry shape — a title, a subtitle, a date range, a link and a description —
 * which covers the long tail of sections without a bespoke editor for each.
 */
export const SECTION_PRESETS: SectionPreset[] = [
    { label: 'Experience', type: 'experience', title: 'Experience' },
    { label: 'Education', type: 'education', title: 'Education' },
    { label: 'Skills', type: 'skills', title: 'Skills' },
    { label: 'Languages', type: 'languages', title: 'Languages' },
    { label: 'Summary', type: 'summary', title: 'Profile' },
    { label: 'Projects', type: 'custom', title: 'Projects' },
    { label: 'Certifications', type: 'custom', title: 'Certifications' },
    { label: 'Publications', type: 'custom', title: 'Publications' },
    { label: 'Awards', type: 'custom', title: 'Awards' },
    { label: 'Volunteering', type: 'custom', title: 'Volunteering' },
    { label: 'Courses', type: 'custom', title: 'Courses & training' },
    { label: 'Conferences', type: 'custom', title: 'Talks & conferences' },
    { label: 'Skill matrix', type: 'matrix', title: 'Skills' },
    { label: 'Table', type: 'matrix', title: 'Table', columns: ['Skill', 'Level', 'Years'] },
    { label: 'Interests', type: 'interests', title: 'Interests' },
    { label: 'References', type: 'custom', title: 'References' },
    { label: 'Text block', type: 'summary', title: 'About' },
    { label: 'Custom list', type: 'custom', title: 'New section' }
]

export function buildSection(preset: SectionPreset): Section {
    const base = { id: uid(), title: preset.title, visible: true }
    if (preset.type === 'summary') return { ...base, type: 'summary', text: '' }
    if (preset.type === 'skills') return { ...base, type: 'skills', skills: '' }
    if (preset.type === 'interests') return { ...base, type: 'interests', skills: '' }
    if (preset.type === 'languages') return { ...base, type: 'languages', entries: [] }
    if (preset.type === 'matrix') {
        const columns = (preset.columns ?? []).map(label => ({ id: uid(), label }))
        const rows = columns.length ? [{ id: uid(), cells: columns.map(() => '') }] : []
        return { ...base, type: 'matrix', columns, rows }
    }
    if (preset.type === 'experience') return { ...base, type: 'experience', entries: [] }
    if (preset.type === 'education') return { ...base, type: 'education', entries: [] }
    return { ...base, type: 'custom', entries: [] }
}
