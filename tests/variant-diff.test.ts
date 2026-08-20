import { describe, expect, it } from 'vitest'
import { diffVariant } from '@/core/variant-diff'
import { defaultResume } from '@/core/state'
import type { Resume } from '@/core/types'

function clone(resume: Resume): Resume {
  return JSON.parse(JSON.stringify(resume)) as Resume
}

describe('diffVariant', () => {
  it('reports no differences between identical copies', () => {
    const base = defaultResume()
    const variant = clone(base)
    const diff = diffVariant(base, variant)
    expect(diff).toEqual({
      hiddenEntries: [],
      sectionsAdded: [],
      sectionsRemoved: [],
      sectionsHidden: [],
      changedEntries: 0,
    })
  })

  it('lists an entry hidden in the variant that was visible in the base', () => {
    const base = defaultResume()
    const variant = clone(base)
    const experience = variant.sections.find(section => section.type === 'experience')
    if (experience && experience.type === 'experience') {
      const entry = experience.entries[0]
      if (entry) entry.hidden = true
    }

    const diff = diffVariant(base, variant)
    expect(diff.hiddenEntries).toHaveLength(1)
  })

  it('does not list an entry that was already hidden in the base', () => {
    const base = defaultResume()
    const experience = base.sections.find(section => section.type === 'experience')
    if (experience && experience.type === 'experience') {
      const entry = experience.entries[0]
      if (entry) entry.hidden = true
    }
    const variant = clone(base)

    const diff = diffVariant(base, variant)
    expect(diff.hiddenEntries).toEqual([])
  })

  it('detects an added, a removed and a hidden section', () => {
    const base = defaultResume()
    const variant = clone(base)

    const removed = variant.sections.shift()
    const hiddenSection = variant.sections[0]
    if (hiddenSection) hiddenSection.visible = false
    variant.sections.push({
      id: 'extra-section',
      type: 'summary',
      title: 'Extra',
      visible: true,
      text: 'New section',
    })

    const diff = diffVariant(base, variant)
    expect(diff.sectionsAdded).toEqual(['Extra'])
    expect(diff.sectionsRemoved).toEqual([removed?.title])
    expect(diff.sectionsHidden).toEqual([hiddenSection?.title])
  })

  it('counts entries whose text differs by id', () => {
    const base = defaultResume()
    const variant = clone(base)
    const experience = variant.sections.find(section => section.type === 'experience')
    if (experience && experience.type === 'experience') {
      const entry = experience.entries[0]
      if (entry) entry.desc = 'Rewritten for this job.'
    }

    const diff = diffVariant(base, variant)
    expect(diff.changedEntries).toBe(1)
  })
})
