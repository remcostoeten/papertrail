import { type MessageKey } from '@/i18n/messages'
import { uid } from '@/shared/uid'
import type { Section, SectionType } from '@/core/types'

export type SectionPreset = {
    /** Interface label for the add button; `title` is the resume text the new section starts with. */
    label: MessageKey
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
    { label: 'editor.preset.experience', type: 'experience', title: 'Experience' },
    { label: 'editor.preset.education', type: 'education', title: 'Education' },
    { label: 'editor.preset.skills', type: 'skills', title: 'Skills' },
    { label: 'editor.preset.languages', type: 'languages', title: 'Languages' },
    { label: 'editor.preset.summary', type: 'summary', title: 'Profile' },
    { label: 'editor.preset.projects', type: 'custom', title: 'Projects' },
    { label: 'editor.preset.certifications', type: 'custom', title: 'Certifications' },
    { label: 'editor.preset.publications', type: 'custom', title: 'Publications' },
    { label: 'editor.preset.awards', type: 'custom', title: 'Awards' },
    { label: 'editor.preset.volunteering', type: 'custom', title: 'Volunteering' },
    { label: 'editor.preset.courses', type: 'custom', title: 'Courses & training' },
    { label: 'editor.preset.conferences', type: 'custom', title: 'Talks & conferences' },
    { label: 'editor.preset.skillMatrix', type: 'matrix', title: 'Skills' },
    {
        label: 'editor.preset.table',
        type: 'matrix',
        title: 'Table',
        columns: ['Skill', 'Level', 'Years']
    },
    { label: 'editor.preset.interests', type: 'interests', title: 'Interests' },
    { label: 'editor.preset.references', type: 'custom', title: 'References' },
    { label: 'editor.preset.textBlock', type: 'summary', title: 'About' },
    { label: 'editor.preset.customList', type: 'custom', title: 'New section' }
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
