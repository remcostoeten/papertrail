import { describe, expect, it } from 'vitest'
import { extractKeywords, matchKeywords, resumeText } from '@/core/keywords'
import { defaultResume } from '@/core/state'
import type { Resume } from '@/core/types'

describe('extractKeywords', () => {
  it('drops stopwords and short tokens', () => {
    const keywords = extractKeywords('We are looking for a great Engineer to join the team')
    const terms = keywords.map(k => k.term)
    expect(terms).toContain('engineer')
    expect(terms).not.toContain('looking')
    expect(terms).not.toContain('great')
    expect(terms).not.toContain('join')
    expect(terms).not.toContain('team')
    expect(terms).not.toContain('we')
    expect(terms).not.toContain('are')
    expect(terms).not.toContain('for')
    expect(terms).not.toContain('a')
    expect(terms).not.toContain('to')
    expect(terms).not.toContain('the')
  })

  it('keeps special characters inside a token', () => {
    const keywords = extractKeywords('Experience with C++, C#, Node.js and front-end frameworks.')
    const terms = keywords.map(k => k.term)
    expect(terms).toContain('c++')
    expect(terms).toContain('c#')
    expect(terms).toContain('node.js')
    expect(terms).toContain('front-end')
    expect(terms).not.toContain('experience.')
  })

  it('counts frequency and ranks the most frequent term first', () => {
    const keywords = extractKeywords(
      'react is great. svelte is nice too. react is fast. react wins. svelte is small. vue exists.',
    )
    expect(keywords[0]).toEqual({ term: 'react', count: 3 })
    expect(keywords.find(k => k.term === 'svelte')).toEqual({ term: 'svelte', count: 2 })
    expect(keywords.find(k => k.term === 'vue')).toEqual({ term: 'vue', count: 1 })
  })

  it('surfaces a two-word phrase only once it repeats', () => {
    const once = extractKeywords('strong communication skills required')
    expect(once.map(k => k.term)).not.toContain('communication skills')

    const twice = extractKeywords(
      'strong communication skills required. excellent communication skills a must.',
    )
    const phrase = twice.find(k => k.term === 'communication skills')
    expect(phrase?.count).toBe(2)
  })

  it('caps the result at 40 keywords', () => {
    const words = Array.from({ length: 60 }, (_, i) => `keyword${i}`).join(' ')
    expect(extractKeywords(words).length).toBeLessThanOrEqual(40)
  })
})

describe('matchKeywords', () => {
  it('is case-insensitive and matches whole-ish words', () => {
    const { present, missing } = matchKeywords(
      [
        { term: 'react', count: 1 },
        { term: 'vue', count: 1 },
      ],
      'Built dashboards with React and TypeScript.',
    )
    expect(present.map(k => k.term)).toEqual(['react'])
    expect(missing.map(k => k.term)).toEqual(['vue'])
  })

  it('does not match a term that is only a substring of a longer word', () => {
    const { present, missing } = matchKeywords(
      [{ term: 'react', count: 1 }],
      'Built with preactive',
    )
    expect(present).toEqual([])
    expect(missing.map(k => k.term)).toEqual(['react'])
  })

  it('respects special characters as part of the word boundary', () => {
    const { present } = matchKeywords(
      [
        { term: 'c#', count: 1 },
        { term: 'node.js', count: 1 },
      ],
      'Backend in C# and Node.js services.',
    )
    expect(present.map(k => k.term).sort()).toEqual(['c#', 'node.js'])
  })
})

describe('resumeText', () => {
  function resume(): Resume {
    return defaultResume()
  }

  it('includes name, title and visible section text', () => {
    const text = resumeText(resume())
    expect(text).toContain('Sam de Vries')
    expect(text).toContain('Frontend Developer')
    expect(text).toContain('TypeScript, React, Node.js')
  })

  it('skips an invisible section entirely', () => {
    const data = resume()
    const summary = data.sections.find(section => section.type === 'summary')
    if (summary) summary.visible = false
    const text = resumeText(data)
    expect(text).not.toContain(summary?.text)
  })

  it('skips a hidden entry but keeps its visible siblings', () => {
    const data = resume()
    const experience = data.sections.find(section => section.type === 'experience')
    if (experience && experience.type === 'experience') {
      const [first, second] = experience.entries
      if (first) first.hidden = true
      if (second) second.hidden = false
      const text = resumeText(data)
      if (first) expect(text).not.toContain(first.org)
      if (second) expect(text).toContain(second.org)
    }
  })
})
