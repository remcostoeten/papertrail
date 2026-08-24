import { defaultResume } from '@/core/state'
import type { Resume, Settings } from '@/core/types'

/**
 * The default resume with settings pinned, so a golden file only changes when the PDF
 * writer changes. Section and entry ids are random but never reach the output.
 */
export function fixture(settings: Partial<Settings>): Resume {
    const resume = defaultResume()
    return { ...resume, settings: { ...resume.settings, ...settings } }
}

/** Replaces the tag list with a labelled matrix, including a row long enough to wrap. */
export function withMatrix(resume: Resume): Resume {
    const sections = resume.sections.map(section => {
        if (section.type !== 'skills') return section
        return {
            id: section.id,
            type: 'matrix' as const,
            title: 'Skills',
            visible: true,
            columns: [],
            rows: [
                { id: 'row-frontend', cells: ['Frontend', 'TypeScript, React, Next.js, CSS'] },
                { id: 'row-backend', cells: ['Backend', 'Node.js, PostgreSQL, Prisma'] },
                {
                    id: 'row-tooling',
                    cells: [
                        'Tooling',
                        'Git, Docker, Vite, Vitest, Playwright, GitHub Actions, ESLint, Prettier, ' +
                            'Storybook, Turborepo, pnpm, Sentry, Datadog, Figma, Linear'
                    ]
                },
                { id: 'row-nolabel', cells: ['', 'Accessibility, Performance'] }
            ]
        }
    })
    return { ...resume, sections }
}

/** A headed three-column table with a subheading, exercising the non-list mode. */
export function withTable(resume: Resume): Resume {
    const sections = resume.sections.map(section => {
        if (section.type !== 'skills') return section
        return {
            id: section.id,
            type: 'matrix' as const,
            title: 'Knowledge matrix',
            visible: true,
            columns: [
                { id: 'col-skill', label: '', weight: 2 },
                { id: 'col-level', label: 'Level' },
                { id: 'col-years', label: 'Experience', align: 'right' as const }
            ],
            rows: [
                { id: 'row-process', kind: 'subhead' as const, cells: ['Process knowledge'] },
                { id: 'row-scrum', cells: ['Agile Scrum', 'Medior', '6+ years'] },
                { id: 'row-focus', kind: 'subhead' as const, cells: ['Focus'] },
                { id: 'row-ibp', cells: ['SAP IBP', 'Senior', '6+ years'] },
                { id: 'row-ariba', cells: ['SAP Ariba', 'Junior', '2 years'] }
            ]
        }
    })
    return { ...resume, sections }
}

/** Exercises the rich-text path: bold, italic, a link, and a bullet list. */
export function withRichText(resume: Resume): Resume {
    const sections = resume.sections.map(section => {
        if (section.type !== 'summary') return section
        return {
            ...section,
            text:
                '<p>Frontend developer with <b>six years</b> of <i>production</i> experience. ' +
                'Portfolio at <a href="https://example.com/work">example.com/work</a>.</p>' +
                '<ul><li>Shipped a design system used by five teams.</li>' +
                '<li>Cut page load from 4.2s to 1.1s.</li></ul>'
        }
    })
    return { ...resume, sections }
}
