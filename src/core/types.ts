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

export type CellAlign = 'left' | 'right'

/** One column of a matrix section, sized relative to its siblings. */
export type TableColumn = {
  id: Uid
  label: string
  /** Share of the row width against the other weights. Treated as 1 when unset. */
  weight?: number
  align?: CellAlign
}

/**
 * One line of a matrix section. A `subhead` spans the full width and labels the rows
 * beneath it; a `row` fills one cell per column.
 */
export type MatrixRow = {
  id: Uid
  kind?: 'row' | 'subhead'
  cells: string[]
}

export type Entry = DetailEntry | LanguageEntry

/** Which column a section lands in on the two-column templates. */
export type ColumnKey = 'auto' | 'main' | 'side'

type SectionBase = {
  id: Uid
  title: string
  visible: boolean
  column?: ColumnKey
  /** Start the section on a fresh page instead of flowing on after the previous one. */
  pageBreak?: boolean
  /**
   * Never split an entry across two pages, and keep the heading with the first one; a
   * section without entries is kept whole. Ignored when the block is taller than a page.
   */
  keepTogether?: boolean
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

/**
 * A table. With no columns declared it renders as the labelled two-column list it has
 * always been: a bold label, and a comma-separated set of values beside it. Declaring
 * columns switches it to a headed table of that width.
 */
export type MatrixSection = SectionBase & {
  type: 'matrix'
  columns: TableColumn[]
  rows: MatrixRow[]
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
  | MatrixSection
  | ExperienceSection
  | EducationSection
  | CustomSection

export type SectionType = Section['type']
export type DetailSectionType = DetailSection['type']
export type EntrySection = LanguagesSection | DetailSection

export type FontKey = 'serif' | 'sans' | 'mix'
export type SizeKey = 's' | 'm' | 'l'
export type SpacingKey = 'compact' | 'normal' | 'relaxed'
/** A named preset, or a custom density multiplier. */
export type SpacingValue = SpacingKey | number
export type TemplateKey = 'classic' | 'split' | 'ledger' | 'plain' | 'latex' | 'compact'
export type PageSizeKey = 'a4' | 'letter'
export type MarginKey = 'narrow' | 'normal' | 'wide'
/** A named preset, or a custom horizontal margin in PostScript points. */
export type MarginValue = MarginKey | number
/** Where the photo sits relative to the header text. */
export type PhotoPosKey = 'right' | 'left' | 'center'

export type Settings = {
  accent: string
  font: FontKey
  size: SizeKey
  spacing: SpacingValue
  template: TemplateKey
  pageSize: PageSizeKey
  margin: MarginValue
  /** Ignored by the sidebar templates, which always centre the photo in the sidebar. */
  photoPos: PhotoPosKey
  /** BCP 47 tag written to the PDF, so a screen reader picks the right voice. */
  lang: string
}

export type Resume = {
  personal: Personal
  sections: Section[]
  settings: Settings
}

export type Revision = {
  id: Uid
  at: number
  data: Resume
  label?: string
}

export type ApplicationStage =
  'preparing' | 'applied' | 'interview' | 'offer' | 'rejected' | 'withdrawn'

export type Application = {
  company: string
  role: string
  url: string
  stage: ApplicationStage
  appliedAt: string
  notes: string
}

export type Draft = {
  id: Uid
  name: string
  updated: number
  data: Resume
  /** The draft this one was tailored from, if it is a tailored variant. */
  baseId?: Uid
  revisions?: Revision[]
  /** Short label for the job this variant targets, e.g. "Acme — Senior FE". */
  target?: string
  /** Pasted job description, used to compute the keyword match in the Tailor drawer. */
  jobText?: string
  application?: Application
  /**
   * Set to a `SAMPLES` key while this draft holds a built-in example. Cycling replaces the
   * data in place instead of littering the library, and Clear removes the draft outright.
   */
  sample?: string
}

/** Records a deletion so it survives a sync instead of being undone by another device. */
export type Tombstone = {
  id: Uid
  at: number
  draft?: Draft
}

export type Library = {
  drafts: Draft[]
  currentId: Uid
  deleted?: Tombstone[]
}

export type Share = {
  token: string
  draftId: Uid
  name: string
  note: string
  created: number
  updated: number
  views: number
  lastViewed: number | null
}

export type ShareEventKind = 'open' | 'download' | 'copy' | 'print'

/** Anonymous by construction: the server records no IP, user agent or identity of any kind. */
export type ShareEvent = {
  at: number
  kind: ShareEventKind
  country: string
  referrer: string
}

export type FontPair = {
  head: string
  body: string
}

export type Template = {
  key: TemplateKey
  label: string
  thumb: string[]
  hint?: { badge: string; reason: string }
}

export type EntryLabels = {
  role: string
  org: string
  newTitle: string
}

/** Narrows a section to the variants that carry an `entries` array. */
export function hasEntries(section: Section): section is EntrySection {
  return (
    section.type === 'languages' ||
    section.type === 'experience' ||
    section.type === 'education' ||
    section.type === 'custom'
  )
}

/** Narrows a section to the labelled two-column list. */
export function isMatrixSection(section: Section): section is MatrixSection {
  return section.type === 'matrix'
}

/** Narrows a section to the variants rendered as comma-separated tag lists. */
export function isTagSection(section: Section): section is TagSection {
  return section.type === 'skills' || section.type === 'interests'
}

/** Narrows a section to the variants using the role/org/date entry editor. */
export function isDetailSection(section: Section): section is DetailSection {
  return section.type === 'experience' || section.type === 'education' || section.type === 'custom'
}
