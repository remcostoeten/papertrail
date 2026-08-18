import type {
  DetailSectionType,
  EntryLabels,
  FontKey,
  FontPair,
  SizeKey,
  SpacingKey,
  Template,
} from '@/types'

export const LIB_KEY = 'papertrail-library-v2'
export const OLD_KEY = 'papertrail-resume-v1'

export const ACCENTS = ['#0E7569', '#1F4E79', '#7A3B69', '#8A5A19', '#4A4A4A', '#284B3C'] as const

export const FONTS: Record<FontKey, FontPair> = {
  serif: { head: '"Source Serif 4"', body: '"Source Serif 4"' },
  sans: { head: '"Public Sans"', body: '"Public Sans"' },
  mix: { head: '"Fraunces"', body: '"Source Sans 3"' },
}

export const SIZES: Record<SizeKey, number> = { s: 0.92, m: 1, l: 1.1 }

export const SPACING: Record<SpacingKey, number> = { compact: 0.82, normal: 1, relaxed: 1.18 }

export const SIDEBAR_TYPES = new Set(['skills', 'languages', 'interests'])

export const ENTRY_LABELS: Record<DetailSectionType, EntryLabels> = {
  experience: { role: 'Job title', org: 'Company', newTitle: 'New role' },
  education: { role: 'Degree / program', org: 'School', newTitle: 'New degree' },
  custom: { role: 'Title', org: 'Subtitle (optional)', newTitle: 'New item' },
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
  'Driver’s license',
]

export const TEMPLATES: Template[] = [
  {
    key: 'classic',
    label: 'Classic',
    thumb: [
      'top:8%;left:8%;width:50%;height:7%',
      'acc top:8%;left:8%;width:50%;height:7%',
      'top:20%;left:8%;width:84%;height:3%',
      'acc top:30%;left:8%;width:30%;height:3%',
      'top:37%;left:8%;width:84%;height:2.5%',
      'top:43%;left:8%;width:70%;height:2.5%',
      'acc top:55%;left:8%;width:30%;height:3%',
      'top:62%;left:8%;width:84%;height:2.5%',
      'top:68%;left:8%;width:60%;height:2.5%',
    ],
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
      'top:57%;left:42%;width:50%;height:2.5%',
    ],
  },
  {
    key: 'ledger',
    label: 'Ledger',
    thumb: [
      'top:8%;left:8%;width:50%;height:7%',
      'acc top:19%;left:8%;width:84%;height:1.5%',
      'acc top:27%;left:8%;width:20%;height:3%',
      'top:27%;left:36%;width:56%;height:2.5%',
      'top:33%;left:36%;width:48%;height:2.5%',
      'acc top:45%;left:8%;width:20%;height:3%',
      'top:45%;left:36%;width:56%;height:2.5%',
      'top:51%;left:36%;width:40%;height:2.5%',
    ],
  },
  {
    key: 'plain',
    label: 'Plain (ATS)',
    thumb: [
      'top:8%;left:8%;width:50%;height:7%',
      'top:20%;left:8%;width:84%;height:3%',
      'top:30%;left:8%;width:30%;height:3%',
      'top:37%;left:8%;width:84%;height:2.5%',
      'top:43%;left:8%;width:70%;height:2.5%',
      'top:55%;left:8%;width:30%;height:3%',
      'top:62%;left:8%;width:84%;height:2.5%',
      'top:68%;left:8%;width:60%;height:2.5%',
    ],
  },
]
