import { hasEntries } from '@/core/types'
import type { Entry, Resume, Section } from '@/core/types'

export type VariantDiff = {
  hiddenEntries: string[]
  sectionsAdded: string[]
  sectionsRemoved: string[]
  sectionsHidden: string[]
  changedEntries: number
}

function entryLabel(entry: Entry): string {
  if ('role' in entry)
    return [entry.role, entry.org].filter(Boolean).join(' — ') || 'Untitled entry'
  return entry.lang || 'Untitled entry'
}

function isEntryHidden(entry: Entry): boolean {
  return 'hidden' in entry && entry.hidden === true
}

function collectEntries(resume: Resume): Map<string, Entry> {
  const map = new Map<string, Entry>()
  resume.sections.forEach(section => {
    if (!hasEntries(section)) return
    section.entries.forEach(entry => map.set(entry.id, entry))
  })
  return map
}

function sectionLabel(section: Section): string {
  return section.title || 'Untitled section'
}

/**
 * Textual comparison between a tailored draft and the base it came from: entries newly
 * hidden, sections added/removed/hidden, and how many shared entries changed. `base` and
 * `variant` are matched by id, not position, since sections and entries can be reordered.
 */
export function diffVariant(base: Resume, variant: Resume): VariantDiff {
  const baseEntries = collectEntries(base)
  const variantEntries = collectEntries(variant)

  const hiddenEntries: string[] = []
  let changedEntries = 0

  variantEntries.forEach((entry, id) => {
    const original = baseEntries.get(id)
    if (!original) return
    if (isEntryHidden(entry) && !isEntryHidden(original)) hiddenEntries.push(entryLabel(entry))
    if (JSON.stringify(entry) !== JSON.stringify(original)) changedEntries += 1
  })

  const baseSections = new Map(base.sections.map(section => [section.id, section]))
  const variantSections = new Map(variant.sections.map(section => [section.id, section]))

  const sectionsAdded: string[] = []
  const sectionsHidden: string[] = []
  variantSections.forEach((section, id) => {
    const original = baseSections.get(id)
    if (!original) {
      sectionsAdded.push(sectionLabel(section))
      return
    }
    if (original.visible && !section.visible) sectionsHidden.push(sectionLabel(section))
  })

  const sectionsRemoved: string[] = []
  baseSections.forEach((section, id) => {
    if (!variantSections.has(id)) sectionsRemoved.push(sectionLabel(section))
  })

  return { hiddenEntries, sectionsAdded, sectionsRemoved, sectionsHidden, changedEntries }
}
