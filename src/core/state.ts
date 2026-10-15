import { ACCENTS } from '@/core/constants'
import { uid } from '@/shared/uid'
import { hasEntries, isMatrixSection, isTagSection } from '@/core/types'
import type {
    ContactField,
    Library,
    MatrixRow,
    MatrixSection,
    Personal,
    Resume,
    Section
} from '@/core/types'

type LegacyPersonal = Personal & {
    email?: string
    phone?: string
    location?: string
    website?: string
    linkedin?: string
    extra?: string
}

export function defaultResume(): Resume {
    return {
        personal: {
            name: 'Sam de Vries',
            title: 'Frontend Developer',
            contacts: [
                { id: uid(), label: 'Email', value: 'sam@example.com' },
                { id: uid(), label: 'Phone', value: '+31 6 1234 5678' },
                { id: uid(), label: 'Location', value: 'Amsterdam, NL' },
                { id: uid(), label: 'Website', value: 'samdevries.dev' },
                { id: uid(), label: 'LinkedIn', value: 'linkedin.com/in/samdevries' }
            ]
        },
        sections: [
            {
                id: uid(),
                type: 'summary',
                title: 'Profile',
                visible: true,
                text: 'Frontend developer with 6 years of experience building fast, accessible web applications. Comfortable owning features end to end, from design conversations to production monitoring.'
            },
            {
                id: uid(),
                type: 'experience',
                title: 'Experience',
                visible: true,
                entries: [
                    {
                        id: uid(),
                        role: 'Senior Frontend Developer',
                        org: 'Nova Labs',
                        loc: 'Amsterdam',
                        start: '2022',
                        end: 'Present',
                        desc: 'Lead developer on the customer dashboard used by 40k businesses.\nCut initial page load from 4.2s to 1.1s and mentored three junior developers.'
                    },
                    {
                        id: uid(),
                        role: 'Frontend Developer',
                        org: 'Bright & Co',
                        loc: 'Utrecht',
                        start: '2019',
                        end: '2022',
                        desc: 'Built and maintained a component library adopted by five product teams.'
                    }
                ]
            },
            {
                id: uid(),
                type: 'education',
                title: 'Education',
                visible: true,
                entries: [
                    {
                        id: uid(),
                        role: 'BSc Computer Science',
                        org: 'University of Amsterdam',
                        loc: '',
                        start: '2015',
                        end: '2019',
                        desc: ''
                    }
                ]
            },
            {
                id: uid(),
                type: 'skills',
                title: 'Skills',
                visible: true,
                skills: 'TypeScript, React, Node.js, CSS, Accessibility, Testing, CI/CD'
            },
            {
                id: uid(),
                type: 'languages',
                title: 'Languages',
                visible: true,
                entries: [
                    { id: uid(), lang: 'Dutch', level: 'Native' },
                    { id: uid(), lang: 'English', level: 'Fluent' }
                ]
            }
        ],
        settings: {
            accent: ACCENTS[4],
            font: 'serif',
            size: 'm',
            spacing: 'normal',
            template: 'classic',
            pageSize: 'a4',
            margin: 'normal',
            photoPos: 'right',
            lang: 'en'
        }
    }
}

export function blankResume(): Resume {
    const resume = defaultResume()
    resume.personal = {
        name: '',
        title: '',
        contacts: [
            { id: uid(), label: 'Email', value: '' },
            { id: uid(), label: 'Phone', value: '' },
            { id: uid(), label: 'Location', value: '' },
            { id: uid(), label: 'Website', value: '' },
            { id: uid(), label: 'LinkedIn', value: '' }
        ]
    }
    resume.sections.forEach((section: Section) => {
        if (section.type === 'summary') section.text = ''
        if (isTagSection(section)) section.skills = ''
        if (isMatrixSection(section)) {
            section.rows = []
            section.columns = []
        }
        if (hasEntries(section)) section.entries = []
    })
    return resume
}

type LegacyMatrixRow = MatrixRow & {
    label?: string
    values?: string
}

/** Folds the pre-table matrix row — a fixed label/values pair — into the cell array. */
function migrateMatrix(section: MatrixSection): void {
    if (!Array.isArray(section.columns)) section.columns = []
    section.rows.forEach(row => {
        const legacy = row as LegacyMatrixRow
        if (!Array.isArray(row.cells)) row.cells = [legacy.label ?? '', legacy.values ?? '']
        delete legacy.label
        delete legacy.values
    })
}

export function migrate(data: Resume): Resume {
    if (!data.settings.template) data.settings.template = 'classic'
    if (!data.settings.lang) data.settings.lang = 'en'
    if (!data.settings.pageSize) data.settings.pageSize = 'a4'
    if (!data.settings.margin) data.settings.margin = 'normal'
    if (!data.settings.photoPos) data.settings.photoPos = 'right'

    const personal = data.personal as LegacyPersonal
    if (!personal.contacts) {
        const legacy: [string, string | undefined][] = [
            ['Email', personal.email],
            ['Phone', personal.phone],
            ['Location', personal.location],
            ['Website', personal.website],
            ['LinkedIn', personal.linkedin],
            ['Extra', personal.extra]
        ]
        const contacts: ContactField[] = legacy
            .filter(([, value]) => value !== undefined)
            .map(([label, value]) => ({ id: uid(), label, value: value ?? '' }))
        personal.contacts = contacts.length ? contacts : [{ id: uid(), label: 'Email', value: '' }]
        delete personal.email
        delete personal.phone
        delete personal.location
        delete personal.website
        delete personal.linkedin
        delete personal.extra
    }

    data.sections.forEach(section => {
        if (isMatrixSection(section)) migrateMatrix(section)
    })
    return data
}

export function currentDraft(library: Library) {
    const found = library.drafts.find(d => d.id === library.currentId)
    if (found) return found
    const first = library.drafts[0]
    if (!first) throw new Error('library has no drafts')
    library.currentId = first.id
    return first
}
