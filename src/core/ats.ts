import { styleOf } from '@/core/style'
import { isSubhead, listValueText, splitList, subheadText, tableMode } from '@/core/table'
import { isDetailSection, isMatrixSection, isTagSection } from '@/core/types'
import type { DetailEntry, MatrixSection, Resume, Section, SectionType, Uid } from '@/core/types'
import { inlineText } from '@/shared/sanitize'

export type AtsSeverity = 'blocker' | 'warning' | 'note'

export type AtsFinding = {
  id: string
  severity: AtsSeverity
  title: string
  detail: string
  /** Set when the finding is about one section, so the UI can point at it. */
  sectionId?: Uid
}

const BLOCK_BREAK = /<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi
const TAG = /<[^>]*>/g

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
}

/** Strips the rich-text markup a field may hold, without needing a DOM. */
export function plainText(html: string): string {
  return html
    .replace(BLOCK_BREAK, '\n')
    .replace(TAG, '')
    .replace(/&[a-z#0-9]+;/gi, match => ENTITIES[match.toLowerCase()] ?? ' ')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n')
}

function detailLines(entry: DetailEntry): string[] {
  const head = [entry.role, entry.org, entry.loc].map(part => part.trim()).filter(Boolean)
  const dates = [entry.start, entry.end].map(part => part.trim()).filter(Boolean)
  const lines: string[] = []
  if (head.length) lines.push(head.join(' — '))
  if (dates.length) lines.push(dates.join(' – '))
  if (entry.link) lines.push(entry.link)
  const desc = plainText(entry.desc)
  if (desc) lines.push(desc)
  return lines
}

function matrixLines(section: MatrixSection): string[] {
  const mode = tableMode(section)
  const lines: string[] = []
  if (mode === 'table') {
    const header = section.columns.map(col => col.label.trim()).filter(Boolean)
    if (header.length) lines.push(header.join('   '))
  }
  section.rows.forEach(row => {
    if (isSubhead(row)) {
      const text = subheadText(row).trim()
      if (text) lines.push(text)
      return
    }
    const cells =
      mode === 'table'
        ? row.cells.map(cell => cell.trim())
        : [row.cells[0] ?? '', listValueText(row.cells[1] ?? '')]
    const text = cells.filter(Boolean).join('   ')
    if (text) lines.push(text)
  })
  return lines
}

function sectionLines(section: Section): string[] {
  const lines: string[] = []
  if (section.title.trim()) lines.push(section.title.trim())

  if (section.type === 'summary') {
    const text = plainText(section.text)
    if (text) lines.push(text)
  } else if (isTagSection(section)) {
    const tags = splitList(section.skills)
    if (tags.length) lines.push(tags.join(', '))
  } else if (isMatrixSection(section)) {
    matrixLines(section).forEach(line => lines.push(line))
  } else if (section.type === 'languages') {
    section.entries.forEach(entry => {
      const text = [entry.lang, entry.level]
        .map(part => part.trim())
        .filter(Boolean)
        .join(' — ')
      if (text) lines.push(text)
    })
  } else {
    section.entries
      .filter(entry => !entry.hidden)
      .forEach(entry => detailLines(entry).forEach(line => lines.push(line)))
  }
  return lines
}

/**
 * What an applicant tracking system reads once it has pulled the text layer out of the
 * exported PDF: the visible content only, in the order it is written to the page. Hidden
 * entries and invisible sections never reach the page, so they never reach the parser.
 */
export function parsedText(resume: Resume): string {
  const lines: string[] = []
  if (resume.personal.name.trim()) lines.push(resume.personal.name.trim())
  if (resume.personal.title.trim()) lines.push(resume.personal.title.trim())
  resume.personal.contacts.forEach(contact => {
    const value = contact.value.trim()
    if (!value) return
    const label = contact.label.trim()
    lines.push(label ? `${label}: ${value}` : value)
  })

  resume.sections
    .filter(section => section.visible)
    .forEach(section => sectionLines(section).forEach(line => lines.push(line)))

  return lines.map(inlineText).join('\n')
}

const COMBINING = /[\u0300-\u036f]/g

const HEADINGS: Partial<Record<SectionType, string[]>> = {
  summary: [
    'summary',
    'professional summary',
    'career summary',
    'profile',
    'professional profile',
    'personal profile',
    'about',
    'about me',
    'objective',
    'career objective',
    'overview',
    'personal statement',
  ],
  experience: [
    'experience',
    'work experience',
    'professional experience',
    'relevant experience',
    'employment',
    'employment history',
    'work history',
    'career history',
    'career',
    'professional background',
  ],
  education: [
    'education',
    'education and training',
    'academic background',
    'academic history',
    'qualifications',
    'training',
  ],
  skills: [
    'skills',
    'technical skills',
    'core skills',
    'key skills',
    'competencies',
    'core competencies',
    'expertise',
    'technologies',
    'tools',
  ],
  languages: ['languages', 'language skills'],
}

function headingKnown(section: Section): boolean {
  const known = HEADINGS[section.type]
  if (!known) return true
  const title = section.title
    .normalize('NFD')
    .replace(COMBINING, '')
    .toLowerCase()
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!title) return false
  return known.includes(title)
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/
const YEAR = /\b(19|20)\d{2}\b/

function digitCount(value: string): number {
  return (value.match(/\d/g) ?? []).length
}

function visibleDetailEntries(resume: Resume): DetailEntry[] {
  const sections = resume.sections.filter(isDetailSection).filter(section => section.visible)
  return sections.flatMap(section => section.entries).filter(entry => !entry.hidden)
}

const ORDER: Record<AtsSeverity, number> = { blocker: 0, warning: 1, note: 2 }

const THIN_WORDS = 150

/**
 * How the resume will survive being parsed, as a ranked list of concrete problems.
 * Deliberately produces no overall score: applicant tracking systems index resumes,
 * they do not grade them, so a number here would imply a threshold that does not exist.
 */
export function atsFindings(resume: Resume): AtsFinding[] {
  const findings: AtsFinding[] = []
  const contacts = resume.personal.contacts.filter(contact => contact.value.trim())

  if (!resume.personal.name.trim()) {
    findings.push({
      id: 'no-name',
      severity: 'blocker',
      title: 'No name',
      detail: 'Add your name as plain text so it can populate the candidate record.',
    })
  }

  if (!contacts.some(contact => EMAIL.test(contact.value))) {
    findings.push({
      id: 'no-email',
      severity: 'blocker',
      title: 'No email address',
      detail: 'Add a plain address such as you@example.com so it can populate the contact field.',
    })
  }

  if (!contacts.some(contact => digitCount(contact.value) >= 7 && !EMAIL.test(contact.value))) {
    findings.push({
      id: 'no-phone',
      severity: 'note',
      title: 'No phone number',
      detail: 'Add a plain phone number if you want it included in the candidate record.',
    })
  }

  const style = styleOf(resume.settings.template)
  const layout = style.layout
  if (layout === 'sidebar') {
    findings.push({
      id: 'sidebar-layout',
      severity: 'warning',
      title: 'Two-column template',
      detail:
        'Some systems mix text from adjacent columns, separating details from the right section. ' +
        'Check the PDF text read-back, or use Plain, Classic or Compact for one column.',
    })
  } else if (layout === 'ledger') {
    findings.push({
      id: 'ledger-layout',
      severity: 'note',
      title: 'Label gutter',
      detail:
        'A left gutter adds a second reading column. Check the PDF text read-back, or use a ' +
        'single-column template to remove that ambiguity.',
    })
  }

  if (resume.personal.photo && style.photo) {
    findings.push({
      id: 'photo',
      severity: 'note',
      title: 'Photo on the resume',
      detail:
        'A parser may ignore the image. Keep your name and every important detail in text as well.',
    })
  }

  resume.sections
    .filter(section => section.visible)
    .forEach(section => {
      if (isMatrixSection(section) && tableMode(section) === 'table' && !style.flattenTables) {
        findings.push({
          id: `table-${section.id}`,
          severity: 'warning',
          title: `“${section.title}” is a table`,
          detail:
            'Some systems separate or reorder text held in table cells. Check the PDF text ' +
            'read-back below. A labelled list keeps related details together more reliably.',
          sectionId: section.id,
        })
      }
      if (!headingKnown(section)) {
        findings.push({
          id: `heading-${section.id}`,
          severity: 'warning',
          title: `Unusual heading: “${section.title || 'untitled'}”`,
          detail:
            'Standard headings make sections easier to identify. Try ' +
            `“${HEADINGS[section.type]?.[0] ?? 'a familiar section name'}”.`,
          sectionId: section.id,
        })
      }
    })

  const undated = visibleDetailEntries(resume).filter(
    entry => entry.start.trim() && !YEAR.test(entry.start),
  )
  if (undated.length) {
    const firstUndatedSection = resume.sections
      .filter(isDetailSection)
      .filter(section => section.visible)
      .find(section =>
        section.entries.some(
          entry => !entry.hidden && entry.start.trim() && !YEAR.test(entry.start),
        ),
      )
    findings.push({
      id: 'unparseable-dates',
      severity: 'warning',
      title: `${undated.length} date${undated.length === 1 ? '' : 's'} without a year`,
      detail:
        'A four-digit year helps systems associate dates with the right role. Use “Mar 2021” or ' +
        '“2021”.',
      ...(firstUndatedSection ? { sectionId: firstUndatedSection.id } : {}),
    })
  }

  if (!resume.sections.some(section => section.visible && section.type === 'experience')) {
    findings.push({
      id: 'no-experience',
      severity: 'warning',
      title: 'No visible work experience',
      detail:
        'Job titles, employers and employment dates cannot be extracted from a hidden or missing ' +
        'section.',
    })
  }

  const words = parsedText(resume).split(/\s+/).filter(Boolean).length
  if (words < THIN_WORDS) {
    findings.push({
      id: 'thin',
      severity: 'note',
      title: `Only ${words} words of text`,
      detail:
        'There is little searchable text. Add specific, relevant evidence where the resume feels ' +
        'incomplete.',
    })
  }

  return findings.sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
}
