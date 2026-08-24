import { ACCENTS } from '@/core/constants'
import { uid } from '@/shared/uid'
import type { Personal, Resume, Section, Settings } from '@/core/types'

export type Sample = {
    key: string
    label: string
    /** One line under the button, so the cycle says what each example is showing off. */
    blurb: string
    build: () => Resume
}

function accent(index: number): string {
    return ACCENTS[index] ?? ACCENTS[0]
}

function personal(name: string, title: string, contacts: [string, string][]): Personal {
    return {
        name,
        title,
        contacts: contacts.map(([label, value]) => ({ id: uid(), label, value }))
    }
}

function summary(title: string, text: string): Section {
    return { id: uid(), type: 'summary', title, visible: true, text }
}

function tags(title: string, skills: string): Section {
    return { id: uid(), type: 'skills', title, visible: true, skills }
}

type EntryInput = {
    role: string
    org: string
    loc?: string
    start: string
    end: string
    desc?: string
    link?: string
}

function details(
    type: 'experience' | 'education' | 'custom',
    title: string,
    entries: EntryInput[]
): Section {
    return {
        id: uid(),
        type,
        title,
        visible: true,
        entries: entries.map(entry => ({
            id: uid(),
            role: entry.role,
            org: entry.org,
            loc: entry.loc ?? '',
            start: entry.start,
            end: entry.end,
            desc: entry.desc ?? '',
            ...(entry.link ? { link: entry.link } : {})
        }))
    }
}

function languages(entries: [string, string][]): Section {
    return {
        id: uid(),
        type: 'languages',
        title: 'Languages',
        visible: true,
        entries: entries.map(([lang, level]) => ({ id: uid(), lang, level }))
    }
}

function table(title: string, columns: string[], rows: string[][]): Section {
    return {
        id: uid(),
        type: 'matrix',
        title,
        visible: true,
        columns: columns.map(label => ({ id: uid(), label })),
        rows: rows.map(cells => ({ id: uid(), cells }))
    }
}

function settings(overrides: Partial<Settings>): Settings {
    return {
        accent: accent(0),
        font: 'serif',
        size: 'm',
        spacing: 'normal',
        template: 'classic',
        pageSize: 'a4',
        margin: 'normal',
        photoPos: 'right',
        lang: 'en',
        ...overrides
    }
}

function designer(): Resume {
    return {
        personal: personal('Noor Bakker', 'Product Designer', [
            ['Email', 'noor@example.com'],
            ['Location', 'Rotterdam, NL'],
            ['Website', 'noorbakker.design'],
            ['LinkedIn', 'linkedin.com/in/noorbakker']
        ]),
        sections: [
            summary(
                'Profile',
                'Product designer working end to end on complex B2B tools — research, interaction design and the front-end handoff. Happiest turning a messy workflow into something people can learn in an afternoon.'
            ),
            details('experience', 'Experience', [
                {
                    role: 'Lead Product Designer',
                    org: 'Kettle',
                    loc: 'Rotterdam',
                    start: '2021',
                    end: 'Present',
                    desc: 'Owned the redesign of the scheduling suite used by 12k planners.\nBuilt the design system shared by three squads and cut new-screen build time roughly in half.'
                },
                {
                    role: 'Product Designer',
                    org: 'Vantage',
                    loc: 'Amsterdam',
                    start: '2018',
                    end: '2021',
                    desc: 'Ran a fortnightly research cycle and turned it into a public roadmap.'
                }
            ]),
            details('custom', 'Selected work', [
                {
                    role: 'Atlas',
                    org: 'Route planning for field teams',
                    start: '2023',
                    end: '',
                    desc: 'Map-first planning tool; drag-to-reorder stops, offline first.'
                },
                {
                    role: 'Ledgerly',
                    org: 'Invoicing for freelancers',
                    start: '2020',
                    end: '',
                    desc: 'Design and front-end for a two-person product that reached 4k users.'
                }
            ]),
            tags(
                'Skills',
                'Figma, Design systems, User research, Prototyping, HTML & CSS, Accessibility'
            ),
            details('education', 'Education', [
                {
                    role: 'BDes Interaction Design',
                    org: 'Willem de Kooning Academie',
                    start: '2014',
                    end: '2018'
                }
            ]),
            languages([
                ['Dutch', 'Native'],
                ['English', 'Fluent'],
                ['German', 'Conversational']
            ])
        ],
        settings: settings({ template: 'split', font: 'sans', accent: accent(2) })
    }
}

function engineer(): Resume {
    return {
        personal: personal('Tomás Reyes', 'Backend Engineer', [
            ['Email', 'tomas@example.com'],
            ['Phone', '+34 600 123 456'],
            ['Location', 'Madrid, ES'],
            ['GitHub', 'github.com/treyes']
        ]),
        sections: [
            summary(
                'Profile',
                'Backend engineer with nine years on payments and data-heavy systems. I like boring infrastructure, tight feedback loops and deleting more code than I add.'
            ),
            details('experience', 'Experience', [
                {
                    role: 'Staff Engineer',
                    org: 'Corriente Pay',
                    loc: 'Madrid',
                    start: '2022',
                    end: 'Present',
                    desc: 'Re-platformed the settlement pipeline onto event sourcing; cut reconciliation from 6 hours to 20 minutes.\nOn-call lead for a service handling €400M a year.'
                },
                {
                    role: 'Senior Backend Engineer',
                    org: 'Tienda',
                    loc: 'Madrid',
                    start: '2018',
                    end: '2022',
                    desc: 'Split a Rails monolith into four services without a single scheduled downtime window.'
                },
                {
                    role: 'Backend Engineer',
                    org: 'Hoja',
                    loc: 'Valencia',
                    start: '2015',
                    end: '2018',
                    desc: 'Built the reporting API and the ETL jobs behind it.'
                }
            ]),
            table(
                'Stack',
                ['Area', 'Tools', 'Years'],
                [
                    ['Languages', 'Go, TypeScript, Ruby', '9'],
                    ['Data', 'PostgreSQL, Kafka, ClickHouse', '7'],
                    ['Infra', 'Kubernetes, Terraform, AWS', '6']
                ]
            ),
            details('education', 'Education', [
                {
                    role: 'MSc Computer Science',
                    org: 'Universidad Politécnica de Madrid',
                    start: '2013',
                    end: '2015'
                }
            ]),
            details('custom', 'Certifications', [
                {
                    role: 'CKA — Certified Kubernetes Administrator',
                    org: 'CNCF',
                    start: '2021',
                    end: ''
                }
            ]),
            languages([
                ['Spanish', 'Native'],
                ['English', 'Fluent']
            ])
        ],
        settings: settings({
            template: 'compact',
            font: 'mix',
            size: 's',
            spacing: 'compact',
            margin: 'narrow',
            accent: accent(1)
        })
    }
}

function researcher(): Resume {
    return {
        personal: personal('Dr. Aoife Lynch', 'Computational Linguist', [
            ['Email', 'a.lynch@example.ac.uk'],
            ['Location', 'Edinburgh, UK'],
            ['Website', 'aoifelynch.ac.uk']
        ]),
        sections: [
            summary(
                'Research statement',
                'Computational linguist working on low-resource morphology and evaluation methodology. Current focus: what benchmark scores fail to capture about morphologically rich languages.'
            ),
            details('education', 'Education', [
                {
                    role: 'PhD Computational Linguistics',
                    org: 'University of Edinburgh',
                    start: '2016',
                    end: '2021',
                    desc: 'Thesis: Morphological segmentation without annotated corpora.'
                },
                {
                    role: 'MA Linguistics',
                    org: 'Trinity College Dublin',
                    start: '2014',
                    end: '2016'
                }
            ]),
            details('experience', 'Appointments', [
                {
                    role: 'Lecturer',
                    org: 'University of Edinburgh',
                    loc: 'School of Informatics',
                    start: '2023',
                    end: 'Present',
                    desc: 'Teach Computational Morphology (MSc) and supervise four PhD students.'
                },
                {
                    role: 'Postdoctoral Researcher',
                    org: 'Charles University',
                    loc: 'Prague',
                    start: '2021',
                    end: '2023'
                }
            ]),
            details('custom', 'Selected publications', [
                {
                    role: 'What segmentation metrics miss',
                    org: 'ACL 2024',
                    start: '2024',
                    end: '',
                    desc: 'Lynch, A. & Novák, P. Proceedings of ACL, pages 1120–1134.'
                },
                {
                    role: 'Unsupervised morphology for Irish',
                    org: 'Computational Linguistics 49(2)',
                    start: '2023',
                    end: '',
                    desc: 'Lynch, A. Pages 301–338.'
                }
            ]),
            details('custom', 'Grants & awards', [
                {
                    role: 'UKRI Future Leaders Fellowship',
                    org: '£1.2M',
                    start: '2024',
                    end: '2028'
                },
                { role: 'Best Paper, EACL', org: '', start: '2022', end: '' }
            ]),
            languages([
                ['English', 'Native'],
                ['Irish', 'Fluent'],
                ['Czech', 'Intermediate']
            ])
        ],
        settings: settings({ template: 'latex', font: 'serif', accent: accent(4), margin: 'wide' })
    }
}

function switcher(): Resume {
    return {
        personal: personal('Jules Moreau', 'Customer Success Manager', [
            ['Email', 'jules@example.com'],
            ['Phone', '+32 470 12 34 56'],
            ['Location', 'Brussels, BE'],
            ['LinkedIn', 'linkedin.com/in/julesmoreau']
        ]),
        sections: [
            summary(
                'Profile',
                'Six years in hospitality management, two years in SaaS support, now running customer success for a 40-person product team. I am the person who reads the ticket backlog end to end.'
            ),
            details('experience', 'Experience', [
                {
                    role: 'Customer Success Manager',
                    org: 'Bloomcart',
                    loc: 'Brussels',
                    start: '2023',
                    end: 'Present',
                    desc: 'Own 60 mid-market accounts worth €2.1M ARR; renewal rate 94%.\nBuilt the onboarding playbook that cut time-to-first-value from 21 days to 9.'
                },
                {
                    role: 'Support Lead',
                    org: 'Bloomcart',
                    loc: 'Brussels',
                    start: '2021',
                    end: '2023',
                    desc: 'Hired and trained four agents; wrote the help centre from scratch.'
                },
                {
                    role: 'Restaurant Manager',
                    org: 'Maison Verte',
                    loc: 'Ghent',
                    start: '2015',
                    end: '2021',
                    desc: 'Ran a 40-cover restaurant and a team of eleven.'
                }
            ]),
            tags(
                'Skills',
                'Account management, Onboarding, HubSpot, SQL basics, Escalation handling, Training'
            ),
            details('education', 'Education', [
                {
                    role: 'Bachelor Hotel Management',
                    org: 'Hotelschool Ter Duinen',
                    start: '2012',
                    end: '2015'
                }
            ]),
            details('custom', 'Volunteering', [
                {
                    role: 'Mentor',
                    org: 'Refugee Talent Belgium',
                    start: '2022',
                    end: 'Present',
                    desc: 'Interview practice and CV review, roughly one evening a month.'
                }
            ]),
            languages([
                ['French', 'Native'],
                ['Dutch', 'Fluent'],
                ['English', 'Fluent']
            ])
        ],
        settings: settings({
            template: 'ledger',
            font: 'sans',
            accent: accent(3),
            spacing: 'relaxed'
        })
    }
}

/** Throwaway resumes the library cycles through, one per template family. */
export const SAMPLES: Sample[] = [
    {
        key: 'designer',
        label: 'Example — Product designer',
        blurb: 'Sidebar template, sans, three columns of contact detail',
        build: designer
    },
    {
        key: 'engineer',
        label: 'Example — Backend engineer',
        blurb: 'Compact template with a skills table and tight spacing',
        build: engineer
    },
    {
        key: 'researcher',
        label: 'Example — Academic',
        blurb: 'Academic template, publications and grants, wide margins',
        build: researcher
    },
    {
        key: 'switcher',
        label: 'Example — Career switcher',
        blurb: 'Modern template, relaxed spacing, non-linear history',
        build: switcher
    }
]

export function sampleIndex(key: string | undefined): number {
    if (!key) return -1
    return SAMPLES.findIndex(sample => sample.key === key)
}
