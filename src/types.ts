export type Uid = string

export type ContactField = {
  id: Uid
  label: string
  value: string
}

export type Personal = {
  name: string
  title: string
  photo?: string
  contacts: ContactField[]
}

export type DetailEntry = {
  id: Uid
  role: string
  org: string
  loc: string
  start: string
  end: string
  desc: string
  /** Optional URL shown after the subtitle — projects, publications, certificates. */
  link?: string
  hidden?: boolean
}

export type LanguageEntry = {
  id: Uid
  lang: string
  level: string
}

export type Entry = DetailEntry | LanguageEntry

/** Which column a section lands in on the two-column templates. */
export type ColumnKey = 'auto' | 'main' | 'side'

type SectionBase = {
  id: Uid
  title: string
  visible: boolean
  column?: ColumnKey
}

export type SummarySection = SectionBase & {
  type: 'summary'
  text: string
}

export type SkillsSection = SectionBase & {
  type: 'skills'
  skills: string
}

export type InterestsSection = SectionBase & {
  type: 'interests'
  skills: string
}

export type TagSection = SkillsSection | InterestsSection

export type LanguagesSection = SectionBase & {
  type: 'languages'
  entries: LanguageEntry[]
}

export type ExperienceSection = SectionBase & {
  type: 'experience'
  entries: DetailEntry[]
}

export type EducationSection = SectionBase & {
  type: 'education'
  entries: DetailEntry[]
}

export type CustomSection = SectionBase & {
  type: 'custom'
  entries: DetailEntry[]
}

export type DetailSection = ExperienceSection | EducationSection | CustomSection

export type Section =
  | SummarySection
  | SkillsSection
  | InterestsSection
  | LanguagesSection
  | ExperienceSection
  | EducationSection
  | CustomSection

export type SectionType = Section['type']
export type DetailSectionType = DetailSection['type']
export type EntrySection = LanguagesSection | DetailSection

export type FontKey = 'serif' | 'sans' | 'mix'
export type SizeKey = 's' | 'm' | 'l'
export type SpacingKey = 'compact' | 'normal' | 'relaxed'
export type TemplateKey = 'classic' | 'split' | 'ledger' | 'plain'
export type PageSizeKey = 'a4' | 'letter'
export type MarginKey = 'narrow' | 'normal' | 'wide'

export type Settings = {
  accent: string
  font: FontKey
  size: SizeKey
  spacing: SpacingKey
  template: TemplateKey
  pageSize: PageSizeKey
  margin: MarginKey
  /** BCP 47 tag written to the PDF, so a screen reader picks the right voice. */
  lang: string
}

export type Resume = {
  personal: Personal
  sections: Section[]
  settings: Settings
}

export type Draft = {
  id: Uid
  name: string
  updated: number
  data: Resume
}

export type Library = {
  drafts: Draft[]
  currentId: Uid
}

export type FontPair = {
  head: string
  body: string
}

export type Template = {
  key: TemplateKey
  label: string
  thumb: string[]
}

export type EntryLabels = {
  role: string
  org: string
  newTitle: string
}

/** Narrows a section to the variants that carry an `entries` array. */
export function hasEntries(section: Section): section is EntrySection {
  return section.type !== 'summary' && section.type !== 'skills' && section.type !== 'interests'
}

/** Narrows a section to the variants rendered as comma-separated tag lists. */
export function isTagSection(section: Section): section is TagSection {
  return section.type === 'skills' || section.type === 'interests'
}

/** Narrows a section to the variants using the role/org/date entry editor. */
export function isDetailSection(section: Section): section is DetailSection {
  return section.type === 'experience' || section.type === 'education' || section.type === 'custom'
}
