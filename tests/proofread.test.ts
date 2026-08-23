import { describe, expect, it } from 'vitest'
import { proofreadFindings } from '@/core/proofread'
import { defaultResume } from '@/core/state'
import type { ProofFinding } from '@/core/proofread'
import type { DetailSection, Resume, SummarySection } from '@/core/types'

function ids(findings: ProofFinding[]): string[] {
  return findings.map(finding => finding.id.replace(/-[^-]*$/, ''))
}

function rule(findings: ProofFinding[], prefix: string): ProofFinding | undefined {
  return findings.find(finding => finding.id.startsWith(prefix))
}

function experience(resume: Resume): DetailSection {
  const section = resume.sections.find(candidate => candidate.type === 'experience')
  if (!section || section.type !== 'experience') throw new Error('no experience section')
  return section
}

function summary(resume: Resume): SummarySection {
  const section = resume.sections.find(candidate => candidate.type === 'summary')
  if (!section || section.type !== 'summary') throw new Error('no summary section')
  return section
}

function list(...items: string[]): string {
  return `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`
}

/** One experience section holding exactly the given bullets, and nothing else to trip a rule. */
function withBullets(...items: string[]): Resume {
  const resume = defaultResume()
  const section = experience(resume)
  const first = section.entries[0]
  if (!first) throw new Error('no entry')
  section.entries = [{ ...first, role: 'Engineer', org: 'Acme', desc: list(...items) }]
  resume.sections = [section]
  return resume
}

describe('typos', () => {
  it('catches a word typed twice in a row', () => {
    const findings = proofreadFindings(withBullets('Shipped the the billing rewrite.'))
    const finding = rule(findings, 'doubled-')
    expect(finding?.severity).toBe('error')
    expect(finding?.quote).toContain('the the')
  })

  it('leaves a legitimate repeat alone', () => {
    expect(ids(proofreadFindings(withBullets('Told them that that was the plan.')))).not.toContain(
      'doubled',
    )
  })

  it('does not read a repeat across a sentence boundary as doubled', () => {
    expect(
      ids(proofreadFindings(withBullets('Moved to Berlin. Berlin doubled the team.'))),
    ).not.toContain('doubled')
  })

  it('flags a doubled space and a space before punctuation', () => {
    const findings = proofreadFindings(withBullets('Owned  the release', 'Shipped it , twice'))
    expect(rule(findings, 'spacing-')?.severity).toBe('warning')
  })

  it('does not read a non-breaking space as a typed double space', () => {
    const resume = withBullets('Owned&nbsp;the release')
    expect(ids(proofreadFindings(resume))).not.toContain('spacing')
  })

  it('flags an empty bullet', () => {
    const findings = proofreadFindings(withBullets('Owned the release', '', 'Ran the migration'))
    expect(rule(findings, 'empty-bullet-')?.title).toContain('1 empty bullet')
  })
})

describe('consistency', () => {
  it('flags bullets that end inconsistently', () => {
    const findings = proofreadFindings(
      withBullets('Owned the release train.', 'Ran the data migration', 'Grew the team to nine.'),
    )
    expect(rule(findings, 'bullet-endings-')?.detail).toContain('2 end with a full stop and 1')
  })

  it('accepts bullets punctuated the same way', () => {
    const findings = proofreadFindings(
      withBullets('Owned the release train', 'Ran the data migration', 'Grew the team to nine'),
    )
    expect(ids(findings)).not.toContain('bullet-endings')
  })

  it('flags a section that mixes past and present openers', () => {
    const findings = proofreadFindings(
      withBullets('Led the platform team', 'Own the release process', 'Shipped four services'),
    )
    expect(rule(findings, 'bullet-tense-')?.severity).toBe('note')
  })

  it('does not read a word merely ending in ed as past tense', () => {
    const findings = proofreadFindings(
      withBullets('Exceed the quota each quarter', 'Own the release process', 'Lead two engineers'),
    )
    expect(ids(findings)).not.toContain('bullet-tense')
  })

  it('flags two different date formats across the resume', () => {
    const resume = defaultResume()
    const section = experience(resume)
    const [first, second] = section.entries
    if (!first || !second) throw new Error('needs two entries')
    first.start = 'Mar 2021'
    first.end = 'Present'
    second.start = '01/2019'
    second.end = '02/2021'
    const finding = rule(proofreadFindings(resume), 'date-format')
    expect(finding?.severity).toBe('warning')
    expect(finding?.detail).toContain('Mar 2021')
    expect(finding?.detail).toContain('03/2021')
  })

  it('accepts one date format used throughout, and ignores an open end', () => {
    const resume = defaultResume()
    experience(resume).entries.forEach(entry => {
      entry.start = 'Mar 2021'
      entry.end = 'Present'
    })
    expect(ids(proofreadFindings(resume))).not.toContain('date-format')
  })
})

describe('phrasing', () => {
  it('flags a duty-shaped opener', () => {
    const findings = proofreadFindings(withBullets('Responsible for the billing service'))
    expect(rule(findings, 'weak-opener-')?.quote).toContain('Responsible for')
  })

  it('flags a first-person bullet', () => {
    const findings = proofreadFindings(withBullets('I led the migration off the monolith'))
    expect(rule(findings, 'first-person-')?.severity).toBe('note')
  })

  it('leaves a first-person summary alone, since that is a style choice', () => {
    const resume = defaultResume()
    summary(resume).text = 'I build systems that outlive me.'
    resume.sections = [summary(resume)]
    expect(ids(proofreadFindings(resume))).not.toContain('first-person')
  })

  it('flags a role whose bullets carry no numbers', () => {
    const findings = proofreadFindings(withBullets('Owned the release train', 'Grew the team'))
    expect(rule(findings, 'unquantified-')?.quote).toBe('Engineer')
  })

  it('accepts a role that quantifies something', () => {
    const findings = proofreadFindings(withBullets('Cut the build from 14 to 3 minutes'))
    expect(ids(findings)).not.toContain('unquantified')
  })
})

describe('scope', () => {
  it('says nothing about an invisible section', () => {
    const resume = withBullets('Shipped the the rewrite')
    resume.sections.forEach(section => {
      section.visible = false
    })
    expect(proofreadFindings(resume)).toEqual([])
  })

  it('says nothing about a hidden entry', () => {
    const resume = withBullets('Shipped the the rewrite')
    experience(resume).entries.forEach(entry => {
      entry.hidden = true
    })
    expect(proofreadFindings(resume)).toEqual([])
  })

  it('ranks errors above warnings and warnings above notes', () => {
    const findings = proofreadFindings(
      withBullets(
        'Shipped the the rewrite.',
        'Owned  the release',
        'Responsible for billing',
        'Ran the migration',
      ),
    )
    const rank = { error: 0, warning: 1, note: 2 }
    const order = findings.map(finding => rank[finding.severity])
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order[0]).toBe(0)
  })

  it('points every section finding at the section it came from', () => {
    const resume = withBullets('Shipped the the rewrite')
    const section = experience(resume)
    proofreadFindings(resume)
      .filter(finding => finding.id !== 'date-format')
      .forEach(finding => expect(finding.sectionId).toBe(section.id))
  })
})
