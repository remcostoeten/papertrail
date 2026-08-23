import { isDetailSection } from '@/core/types'
import type { DetailEntry, Resume, Section, Uid } from '@/core/types'

export type ProofSeverity = 'error' | 'warning' | 'note'

export type ProofFinding = {
  id: string
  severity: ProofSeverity
  title: string
  detail: string
  /** The offending wording, quoted back so it can be found on the sheet. */
  quote?: string
  sectionId?: Uid
}

const BLOCK_BREAK = /<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi
const TAG = /<[^>]*>/g
const LIST_ITEM = /<li[^>]*>([\s\S]*?)<\/li>/gi

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
}

/**
 * The text of a field with its markup dropped but its spacing left alone. `plainText` in
 * `ats.ts` normalises runs of whitespace, which is exactly what the spacing rule here has
 * to see, and it decodes `&nbsp;` to a space, which would read as a typed double space.
 */
function fieldText(html: string): string {
  return html
    .replace(BLOCK_BREAK, '\n')
    .replace(TAG, '')
    .replace(/&[a-z#0-9]+;/gi, match => ENTITIES[match.toLowerCase()] ?? ' ')
}

function lines(html: string): string[] {
  return fieldText(html)
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
}

/** The list items of a rich field, or null when it holds no list. Empty items are kept. */
function bulletsOf(html: string): string[] | null {
  const items: string[] = []
  LIST_ITEM.lastIndex = 0
  for (let match = LIST_ITEM.exec(html); match; match = LIST_ITEM.exec(html)) {
    items.push(fieldText(match[1] ?? '').trim())
  }
  return items.length ? items : null
}

type EntryText = {
  entry: DetailEntry
  bullets: string[]
  list: boolean
}

type SectionText = {
  section: Section
  /** Every checkable run of prose, bullets included, in reading order. */
  prose: string[]
  bullets: string[]
  entries: EntryText[]
}

function entryText(entry: DetailEntry): EntryText {
  const bullets = bulletsOf(entry.desc)
  return { entry, bullets: bullets ?? lines(entry.desc), list: !!bullets }
}

function sectionText(section: Section): SectionText {
  if (section.type === 'summary') {
    return { section, prose: lines(section.text), bullets: [], entries: [] }
  }
  if (!isDetailSection(section)) {
    return { section, prose: [], bullets: [], entries: [] }
  }

  const entries = section.entries.filter(entry => !entry.hidden).map(entryText)
  const prose: string[] = []
  const bullets: string[] = []
  entries.forEach(item => {
    if (item.entry.role.trim()) prose.push(item.entry.role)
    if (item.entry.org.trim()) prose.push(item.entry.org)
    item.bullets.forEach(bullet => {
      prose.push(bullet)
      if (item.list) bullets.push(bullet)
    })
  })
  return { section, prose, bullets, entries }
}

function readSections(resume: Resume): SectionText[] {
  return resume.sections.filter(section => section.visible).map(sectionText)
}

const QUOTE_PAD = 24

function quoteAround(text: string, index: number, length: number): string {
  const from = Math.max(0, index - QUOTE_PAD)
  const to = Math.min(text.length, index + length + QUOTE_PAD)
  const body = text.slice(from, to).replace(/\s+/g, ' ').trim()
  return `${from > 0 ? '…' : ''}${body}${to < text.length ? '…' : ''}`
}

type Hit = {
  sectionId: Uid
  quote: string
}

function firstOf(hits: Hit[]): string | undefined {
  return hits[0]?.quote
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

const DOUBLED = /\b([a-z']{2,})(\s+)\1\b/gi
const DOUBLED_OK = new Set(['had', 'that'])

function doubledWords(block: SectionText): Hit[] {
  const hits: Hit[] = []
  block.prose.forEach(text => {
    DOUBLED.lastIndex = 0
    for (let match = DOUBLED.exec(text); match; match = DOUBLED.exec(text)) {
      const word = (match[1] ?? '').toLowerCase()
      if (DOUBLED_OK.has(word)) continue
      hits.push({
        sectionId: block.section.id,
        quote: quoteAround(text, match.index, match[0].length),
      })
    }
  })
  return hits
}

const SPACING = / {2,}| [,.;:!?]/g

function spacing(block: SectionText): Hit[] {
  const hits: Hit[] = []
  block.prose.forEach(text => {
    SPACING.lastIndex = 0
    for (let match = SPACING.exec(text); match; match = SPACING.exec(text)) {
      hits.push({
        sectionId: block.section.id,
        quote: quoteAround(text, match.index, match[0].length),
      })
    }
  })
  return hits
}

const MIN_ENDING_WORDS = 3
const MIN_ENDING_BULLETS = 3

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

type EndingSplit = {
  stopped: number
  bare: number
}

function endingSplit(bullets: string[]): EndingSplit {
  const measured = bullets.filter(bullet => wordCount(bullet) >= MIN_ENDING_WORDS)
  return {
    stopped: measured.filter(bullet => bullet.endsWith('.')).length,
    bare: measured.filter(bullet => !/[.!?]$/.test(bullet)).length,
  }
}

const NOT_PAST = new Set([
  'embed',
  'exceed',
  'feed',
  'indeed',
  'lead',
  'need',
  'proceed',
  'speed',
  'succeed',
])

const IRREGULAR_PAST = new Set([
  'began',
  'brought',
  'built',
  'chose',
  'cut',
  'drew',
  'drove',
  'grew',
  'held',
  'kept',
  'led',
  'made',
  'met',
  'oversaw',
  'ran',
  'rebuilt',
  'rose',
  'sent',
  'set',
  'sold',
  'spoke',
  'taught',
  'took',
  'won',
  'wrote',
])

const PRESENT_VERBS = new Set([
  'architect',
  'automate',
  'build',
  'collaborate',
  'coordinate',
  'create',
  'define',
  'deliver',
  'design',
  'develop',
  'drive',
  'grow',
  'improve',
  'launch',
  'lead',
  'maintain',
  'manage',
  'mentor',
  'migrate',
  'oversee',
  'own',
  'partner',
  'plan',
  'reduce',
  'refactor',
  'review',
  'run',
  'scale',
  'ship',
  'support',
  'write',
])

function firstWord(text: string): string {
  return (text.trim().split(/[\s,.;:]+/)[0] ?? '').toLowerCase()
}

function isPastOpener(bullet: string): boolean {
  const word = firstWord(bullet)
  if (IRREGULAR_PAST.has(word)) return true
  return word.length > 3 && word.endsWith('ed') && !NOT_PAST.has(word)
}

function isPresentOpener(bullet: string): boolean {
  return PRESENT_VERBS.has(firstWord(bullet))
}

const WEAK_OPENER =
  /^(responsible for|worked on|helped (with|to)\b|duties included|tasked with|assisted with|involved in|participated in)/i

const FIRST_PERSON = /\b(i|i'm|i've|my|me|we|our|us)\b/i

const DATE_SHAPES: { id: string; label: string; test: RegExp }[] = [
  { id: 'month-year', label: 'Mar 2021', test: /^[a-z]{3,9}\.?\s+(19|20)\d{2}$/i },
  { id: 'numeric-month-year', label: '03/2021', test: /^(0?[1-9]|1[0-2])[/-](19|20)\d{2}$/ },
  { id: 'year-month', label: '2021-03', test: /^(19|20)\d{2}-(0?[1-9]|1[0-2])$/ },
  { id: 'full-date', label: '01/03/2021', test: /^\d{1,2}[/-]\d{1,2}[/-](19|20)\d{2}$/ },
  { id: 'year', label: '2021', test: /^(19|20)\d{2}$/ },
]

const OPEN_ENDED = /^(present|current|now|ongoing|today|date|heden)$/i

function dateShape(value: string): { id: string; label: string } | null {
  const text = value.trim()
  if (!text || OPEN_ENDED.test(text)) return null
  return DATE_SHAPES.find(shape => shape.test.test(text)) ?? null
}

const ORDER: Record<ProofSeverity, number> = { error: 0, warning: 1, note: 2 }

function dateFindings(blocks: SectionText[]): ProofFinding[] {
  const seen = new Map<string, { label: string; sectionId: Uid }>()
  blocks
    .filter(block => isDetailSection(block.section))
    .forEach(block => {
      block.entries.forEach(({ entry }) => {
        ;[entry.start, entry.end].forEach(value => {
          const shape = dateShape(value)
          if (shape && !seen.has(shape.id)) {
            seen.set(shape.id, { label: shape.label, sectionId: block.section.id })
          }
        })
      })
    })

  if (seen.size < 2) return []
  const shapes = Array.from(seen.values())
  return [
    {
      id: 'date-format',
      severity: 'warning',
      title: 'Dates are written more than one way',
      detail:
        `The resume mixes ${shapes.map(shape => `“${shape.label}”`).join(' and ')}. ` +
        'Pick one and use it for every entry.',
      ...(shapes[0] ? { sectionId: shapes[0].sectionId } : {}),
    },
  ]
}

function sectionFindings(block: SectionText): ProofFinding[] {
  const findings: ProofFinding[] = []
  const { section } = block
  const name = section.title.trim() || 'this section'

  const doubled = doubledWords(block)
  if (doubled.length) {
    findings.push({
      id: `doubled-${section.id}`,
      severity: 'error',
      title: `${plural(doubled.length, 'repeated word', 'repeated words')} in “${name}”`,
      detail: 'A word is typed twice in a row.',
      sectionId: section.id,
      ...(firstOf(doubled) ? { quote: firstOf(doubled) } : {}),
    })
  }

  const spaced = spacing(block)
  if (spaced.length) {
    findings.push({
      id: `spacing-${section.id}`,
      severity: 'warning',
      title: `${plural(spaced.length, 'spacing slip', 'spacing slips')} in “${name}”`,
      detail: 'A doubled space, or a space before a comma or full stop.',
      sectionId: section.id,
      ...(firstOf(spaced) ? { quote: firstOf(spaced) } : {}),
    })
  }

  const empty = block.bullets.filter(bullet => !bullet).length
  if (empty) {
    findings.push({
      id: `empty-bullet-${section.id}`,
      severity: 'warning',
      title: `${plural(empty, 'empty bullet', 'empty bullets')} in “${name}”`,
      detail: 'An empty list item still takes a line on the page.',
      sectionId: section.id,
    })
  }

  const filled = block.bullets.filter(Boolean)
  if (filled.length >= MIN_ENDING_BULLETS) {
    const { stopped, bare } = endingSplit(filled)
    if (stopped && bare) {
      findings.push({
        id: `bullet-endings-${section.id}`,
        severity: 'warning',
        title: `Bullets in “${name}” end inconsistently`,
        detail: `${stopped} end with a full stop and ${bare} do not. Punctuate them the same way.`,
        sectionId: section.id,
      })
    }

    const past = filled.filter(isPastOpener).length
    const present = filled.filter(isPresentOpener).length
    if (past && present) {
      findings.push({
        id: `bullet-tense-${section.id}`,
        severity: 'note',
        title: `Bullets in “${name}” mix tenses`,
        detail:
          `${past} start in the past tense and ${present} in the present. Conventionally a ` +
          'current role reads in the present and every finished one in the past.',
        sectionId: section.id,
      })
    }
  }

  const weak = filled.filter(bullet => WEAK_OPENER.test(bullet))
  if (weak.length) {
    findings.push({
      id: `weak-opener-${section.id}`,
      severity: 'note',
      title: `${plural(weak.length, 'bullet describes', 'bullets describe')} a duty in “${name}”`,
      detail:
        'Openings like “Responsible for” describe the job rather than your work. Start with what ' +
        'you did.',
      sectionId: section.id,
      ...(weak[0] ? { quote: weak[0] } : {}),
    })
  }

  const personal = filled.filter(bullet => FIRST_PERSON.test(bullet))
  if (personal.length) {
    findings.push({
      id: `first-person-${section.id}`,
      severity: 'note',
      title: `${plural(personal.length, 'bullet uses', 'bullets use')} “I” or “we” in “${name}”`,
      detail: 'Resume bullets conventionally drop the pronoun: “Led the migration”, not “I led”.',
      sectionId: section.id,
      ...(personal[0] ? { quote: personal[0] } : {}),
    })
  }

  if (section.type === 'experience') {
    const unquantified = block.entries.filter(
      item =>
        item.bullets.filter(Boolean).length && !item.bullets.some(bullet => /\d/.test(bullet)),
    )
    if (unquantified.length) {
      findings.push({
        id: `unquantified-${section.id}`,
        severity: 'note',
        title: `${plural(unquantified.length, 'role has', 'roles have')} no numbers in “${name}”`,
        detail:
          'Scale and outcome are what a reader remembers — team size, volume, percentage, ' +
          'duration. Add them where you can support them.',
        sectionId: section.id,
        ...(unquantified[0] ? { quote: unquantified[0].entry.role } : {}),
      })
    }
  }

  return findings
}

/**
 * Wording problems in the visible resume: typos, inconsistencies and weak phrasing, each
 * tied to the section it sits in. Deliberately no score and no rewriting — every finding
 * names something concrete the writer can decide about.
 */
export function proofreadFindings(resume: Resume): ProofFinding[] {
  const blocks = readSections(resume)
  const findings = blocks.flatMap(sectionFindings).concat(dateFindings(blocks))
  return findings.sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
}
