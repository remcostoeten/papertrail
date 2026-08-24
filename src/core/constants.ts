import type {
    DetailSectionType,
    EntryLabels,
    FontKey,
    FontPair,
    SizeKey,
    SpacingKey,
    SpacingValue,
    Template
} from '@/core/types'

export const LIB_KEY = 'papertrail-library-v2'
export const OLD_KEY = 'papertrail-resume-v1'
export const ACCOUNT_KEY = 'papertrail-account-v1'
export const TOUR_KEY = 'papertrail-tour-v2'
export const PENDING_COPY_KEY = 'papertrail-pending-copy-v1'
/** Share events this browser has already reported, so a second click is not a second reader. */
export const REPORTED_ONCE_KEY = 'papertrail-share-reported-v1'
/** Query parameter the share viewer sends a reader to the editor with, carrying the share token. */
export const COPY_PARAM = 'copy'

export const ACCENTS = ['#0E7569', '#1F4E79', '#7A3B69', '#8A5A19', '#4A4A4A', '#284B3C'] as const

export const FONTS: Record<FontKey, FontPair> = {
    serif: { head: '"Source Serif 4"', body: '"Source Serif 4"' },
    sans: { head: '"Public Sans"', body: '"Public Sans"' },
    mix: { head: '"Fraunces"', body: '"Source Sans 3"' }
}

export const SIZES: Record<SizeKey, number> = { s: 0.92, m: 1, l: 1.1 }

export const SPACING: Record<SpacingKey, number> = { compact: 0.82, normal: 1, relaxed: 1.18 }

/** How far a custom density may be dragged, as a multiplier of the normal preset. */
export const SPACING_RANGE = { min: 0.6, max: 1.6, step: 0.02 }

/** Resolves a stored density — preset name or custom multiplier — to a multiplier. */
export function spacingScale(spacing: SpacingValue): number {
    if (typeof spacing === 'number' && Number.isFinite(spacing)) {
        return Math.min(SPACING_RANGE.max, Math.max(SPACING_RANGE.min, spacing))
    }
    return SPACING[spacing as SpacingKey] ?? SPACING.normal
}

export const ENTRY_LABELS: Record<DetailSectionType, EntryLabels> = {
    experience: { role: 'Job title', org: 'Company', newTitle: 'New role' },
    education: { role: 'Degree / program', org: 'School', newTitle: 'New degree' },
    custom: { role: 'Title', org: 'Subtitle (optional)', newTitle: 'New item' }
}

export const QUICK_FIELDS = [
    'Email',
    'Phone',
    'Location',
    'Website',
    'LinkedIn',
    'GitHub',
    'Nationality',
    'Date of birth',
    'Driver’s license'
]

export const TEMPLATES: Template[] = [
    {
        key: 'classic',
        label: 'Classic',
        hint: {
            badge: 'Recommended',
            reason: 'The strongest all-round choice for most roles and ways of sharing a resume.'
        },
        thumb: [
            'top:8%;left:8%;width:50%;height:7%',
            'acc top:8%;left:8%;width:50%;height:7%',
            'top:20%;left:8%;width:84%;height:3%',
            'acc top:30%;left:8%;width:30%;height:3%',
            'top:37%;left:8%;width:84%;height:2.5%',
            'top:43%;left:8%;width:70%;height:2.5%',
            'acc top:55%;left:8%;width:30%;height:3%',
            'top:62%;left:8%;width:84%;height:2.5%',
            'top:68%;left:8%;width:60%;height:2.5%'
        ]
    },
    {
        key: 'plain',
        label: 'Simple',
        hint: {
            badge: 'ATS-friendly',
            reason:
                'Best for application portals: one column, no colour or photo, skills as running text, ' +
                'and tables read one row per line. Parsing still depends on the employer’s system.'
        },
        thumb: [
            'top:8%;left:8%;width:50%;height:7%',
            'top:20%;left:8%;width:84%;height:3%',
            'top:30%;left:8%;width:30%;height:3%',
            'top:37%;left:8%;width:84%;height:2.5%',
            'top:43%;left:8%;width:70%;height:2.5%',
            'top:55%;left:8%;width:30%;height:3%',
            'top:62%;left:8%;width:84%;height:2.5%',
            'top:68%;left:8%;width:60%;height:2.5%'
        ]
    },
    {
        key: 'ledger',
        label: 'Modern',
        thumb: [
            'top:8%;left:8%;width:50%;height:7%',
            'acc top:19%;left:8%;width:84%;height:1.5%',
            'acc top:27%;left:8%;width:20%;height:3%',
            'top:27%;left:36%;width:56%;height:2.5%',
            'top:33%;left:36%;width:48%;height:2.5%',
            'acc top:45%;left:8%;width:20%;height:3%',
            'top:45%;left:36%;width:56%;height:2.5%',
            'top:51%;left:36%;width:40%;height:2.5%'
        ]
    },
    {
        key: 'split',
        label: 'Sidebar',
        thumb: [
            'acc top:8%;left:8%;width:55%;height:7%',
            'acc top:22%;left:8%;width:26%;height:70%;opacity:.18',
            'top:26%;left:11%;width:20%;height:2.5%',
            'top:32%;left:11%;width:18%;height:2.5%',
            'top:38%;left:11%;width:20%;height:2.5%',
            'acc top:24%;left:42%;width:26%;height:3%',
            'top:31%;left:42%;width:50%;height:2.5%',
            'top:37%;left:42%;width:44%;height:2.5%',
            'acc top:50%;left:42%;width:26%;height:3%',
            'top:57%;left:42%;width:50%;height:2.5%'
        ]
    },
    {
        key: 'latex',
        label: 'Academic',
        thumb: [
            'top:8%;left:8%;width:38%;height:6%',
            'top:9%;left:62%;width:30%;height:2.5%',
            'top:15%;left:8%;width:24%;height:2.5%',
            'top:15%;left:66%;width:26%;height:2.5%',
            'top:26%;left:8%;width:26%;height:3%',
            'top:31%;left:8%;width:84%;height:1%',
            'top:37%;left:8%;width:40%;height:2.5%',
            'top:37%;left:74%;width:18%;height:2.5%',
            'top:43%;left:11%;width:34%;height:2.2%',
            'top:43%;left:70%;width:22%;height:2.2%',
            'top:50%;left:11%;width:81%;height:2.2%',
            'top:56%;left:11%;width:66%;height:2.2%',
            'top:66%;left:8%;width:26%;height:3%',
            'top:71%;left:8%;width:84%;height:1%',
            'top:77%;left:8%;width:40%;height:2.5%',
            'top:77%;left:74%;width:18%;height:2.5%'
        ]
    },
    {
        key: 'compact',
        label: 'Compact',
        thumb: [
            'top:7%;left:28%;width:44%;height:5.5%',
            'top:14%;left:34%;width:32%;height:2.8%',
            'top:19%;left:24%;width:52%;height:2.2%',
            'top:25%;left:8%;width:84%;height:0.7%;opacity:.35',
            'acc top:31%;left:8%;width:22%;height:2.2%',
            'top:34.5%;left:8%;width:84%;height:0.7%;opacity:.35',
            'top:39%;left:8%;width:44%;height:2.4%',
            'top:39%;left:76%;width:16%;height:2.4%',
            'top:44%;left:8%;width:32%;height:2.4%',
            'top:49%;left:10%;width:82%;height:2%',
            'top:53.5%;left:10%;width:74%;height:2%',
            'top:58%;left:10%;width:80%;height:2%',
            'acc top:66%;left:8%;width:22%;height:2.2%',
            'top:69.5%;left:8%;width:84%;height:0.7%;opacity:.35',
            'top:74%;left:8%;width:44%;height:2.4%',
            'top:74%;left:76%;width:16%;height:2.4%'
        ]
    }
]
