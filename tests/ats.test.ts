import { describe, expect, it } from 'vitest'
import { atsFindings, parsedText, plainText } from '@/core/ats'
import { defaultResume } from '@/core/state'
import { fixture } from './helpers/fixture'
import type { AtsFinding } from '@/core/ats'
import type { DetailSection, Resume } from '@/core/types'

function ids(findings: AtsFinding[]): string[] {
  return findings.map(finding => finding.id)
}

function firstExperience(resume: Resume): DetailSection {
  const section = resume.sections.find(candidate => candidate.type === 'experience')
  if (!section || section.type !== 'experience') throw new Error('no experience section')
  return section
}

describe('plainText', () => {
  it('turns block markup into line breaks and drops the tags', () => {
    expect(plainText('<ul><li>Shipped it</li><li>Owned it</li></ul>')).toBe('Shipped it\nOwned it')
  })

  it('decodes the entities the editor writes', () => {
    expect(plainText('Research &amp; development &lt;fast&gt;')).toBe(
      'Research & development <fast>',
    )
  })

  it('keeps plain text untouched', () => {
    expect(plainText('Just a sentence.')).toBe('Just a sentence.')
  })
})

describe('parsedText', () => {
  it('leads with the name and labels each contact', () => {
    const resume = defaultResume()
    const lines = parsedText(resume).split('\n')
    expect(lines[0]).toBe(resume.personal.name)
    expect(parsedText(resume)).toContain(
      `${resume.personal.contacts[0]?.label}: ${resume.personal.contacts[0]?.value}`,
    )
  })

  it('omits an invisible section, because it never reaches the page', () => {
    const resume = defaultResume()
    const section = firstExperience(resume)
    expect(parsedText(resume)).toContain(section.title)

    section.visible = false
    expect(parsedText(resume)).not.toContain(section.title)
  })

  it('omits a hidden entry', () => {
    const resume = defaultResume()
    const entry = firstExperience(resume).entries[0]
    if (!entry) throw new Error('no entry')
    expect(parsedText(resume)).toContain(entry.role)

    entry.hidden = true
    expect(parsedText(resume)).not.toContain(entry.role)
  })
})

describe('atsFindings', () => {
  it('raises nothing worse than a note for the default resume on a single-column template', () => {
    const findings = atsFindings(fixture({ template: 'plain' }))
    expect(findings.every(finding => finding.severity === 'note')).toBe(true)
    expect(ids(findings)).toEqual(['thin'])
  })

  it('ranks blockers ahead of warnings, and warnings ahead of notes', () => {
    const resume = fixture({ template: 'split' })
    resume.personal.name = ''
    resume.personal.photo = 'data:image/png;base64,iVBORw0KGgo='

    const rank = { blocker: 0, warning: 1, note: 2 }
    const severities = atsFindings(resume).map(finding => rank[finding.severity])
    expect(severities).toEqual([...severities].sort((a, b) => a - b))
    expect(severities[0]).toBe(rank.blocker)
    expect(severities.at(-1)).toBe(rank.note)
  })

  it('flags a missing email but accepts one held in any contact field', () => {
    const resume = fixture({ template: 'plain' })
    const email = resume.personal.contacts.find(contact => contact.value.includes('@'))
    if (!email) throw new Error('fixture has no email')

    email.value = 'not an address'
    expect(ids(atsFindings(resume))).toContain('no-email')

    email.label = 'Reach me'
    email.value = 'someone@example.com'
    expect(ids(atsFindings(resume))).not.toContain('no-email')
  })

  it('flags the two-column template as a parsing risk', () => {
    expect(ids(atsFindings(fixture({ template: 'split' })))).toContain('sidebar-layout')
    expect(ids(atsFindings(fixture({ template: 'classic' })))).not.toContain('sidebar-layout')
  })

  it('flags a heading a parser will not recognise', () => {
    const resume = fixture({ template: 'plain' })
    const section = firstExperience(resume)
    section.title = 'Where I have been'

    const finding = atsFindings(resume).find(candidate => candidate.id === `heading-${section.id}`)
    expect(finding?.severity).toBe('warning')
    expect(finding?.detail).toContain('experience')
    expect(finding?.sectionId).toBe(section.id)
  })

  it('accepts a known heading whatever its casing or punctuation', () => {
    const resume = fixture({ template: 'plain' })
    firstExperience(resume).title = 'WORK EXPERIENCE:'
    expect(ids(atsFindings(resume)).some(id => id.startsWith('heading-'))).toBe(false)
  })

  it('flags a start date carrying no four-digit year', () => {
    const resume = fixture({ template: 'plain' })
    const entry = firstExperience(resume).entries[0]
    if (!entry) throw new Error('no entry')

    entry.start = 'last spring'
    const finding = atsFindings(resume).find(candidate => candidate.id === 'unparseable-dates')
    expect(finding?.sectionId).toBe(firstExperience(resume).id)

    entry.start = 'Mar 2021'
    expect(ids(atsFindings(resume))).not.toContain('unparseable-dates')
  })

  it('flags a matrix rendered as a headed table, not one rendered as a list', () => {
    const resume = fixture({ template: 'classic' })
    const skills = resume.sections.find(section => section.type === 'skills')
    if (!skills) throw new Error('no skills section')

    resume.sections = resume.sections.map(section =>
      section.id === skills.id
        ? {
            id: skills.id,
            type: 'matrix' as const,
            title: 'Skills',
            visible: true,
            columns: [],
            rows: [{ id: 'r1', cells: ['Frontend', 'TypeScript, React'] }],
          }
        : section,
    )
    expect(ids(atsFindings(resume))).not.toContain(`table-${skills.id}`)

    resume.sections = resume.sections.map(section =>
      section.id === skills.id && section.type === 'matrix'
        ? {
            ...section,
            columns: [
              { id: 'c1', label: 'Area' },
              { id: 'c2', label: 'Tools' },
            ],
          }
        : section,
    )
    expect(ids(atsFindings(resume))).toContain(`table-${skills.id}`)

    resume.settings.template = 'plain'
    expect(ids(atsFindings(resume))).not.toContain(`table-${skills.id}`)
  })

  it('does not note a photo the template leaves off the page', () => {
    const resume = fixture({ template: 'classic' })
    resume.personal.photo = 'data:image/png;base64,iVBORw0KGgo='
    expect(ids(atsFindings(resume))).toContain('photo')

    resume.settings.template = 'plain'
    expect(ids(atsFindings(resume))).not.toContain('photo')
  })

  it('never returns a score', () => {
    const report = atsFindings(fixture({ template: 'split' }))
    report.forEach(finding => {
      expect(finding).not.toHaveProperty('score')
    })
  })
})

describe('parsedText with inline formatting', () => {
  it('reads the words, not the markup, from a formatted one-line field', () => {
    const resume = defaultResume()
    resume.personal.name = 'Nina <b>Kowalski</b>'
    const entry = firstExperience(resume).entries[0]
    if (entry) entry.role = 'Staff <i>Engineer</i> &amp; Lead'
    const text = parsedText(resume)
    expect(text).toContain('Nina Kowalski')
    expect(text).toContain('Staff Engineer & Lead')
    expect(text).not.toContain('<')
  })
})
