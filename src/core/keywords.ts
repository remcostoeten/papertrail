import { hasEntries, isMatrixSection, isTagSection } from '@/core/types'
import type { Entry, Resume } from '@/core/types'
import { inlineText } from '@/shared/sanitize'

export type Keyword = {
  term: string
  count: number
}

export type KeywordMatch = {
  present: Keyword[]
  missing: Keyword[]
}

const STOPWORDS = new Set([
  'a',
  'about',
  'above',
  'after',
  'again',
  'against',
  'all',
  'am',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'because',
  'been',
  'before',
  'being',
  'below',
  'between',
  'both',
  'but',
  'by',
  'can',
  'cannot',
  'could',
  'did',
  'do',
  'does',
  'doing',
  'down',
  'during',
  'each',
  'few',
  'for',
  'from',
  'further',
  'had',
  'has',
  'have',
  'having',
  'he',
  'her',
  'here',
  'hers',
  'herself',
  'him',
  'himself',
  'his',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'itself',
  'just',
  'like',
  'me',
  'more',
  'most',
  'my',
  'myself',
  'no',
  'nor',
  'not',
  'now',
  'of',
  'off',
  'on',
  'once',
  'only',
  'or',
  'other',
  'our',
  'ours',
  'ourselves',
  'out',
  'over',
  'own',
  'per',
  'same',
  'she',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'theirs',
  'them',
  'themselves',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'under',
  'until',
  'up',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'whom',
  'why',
  'will',
  'with',
  'within',
  'without',
  'would',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
  'also',
  'ability',
  'across',
  'applicant',
  'applicants',
  'candidate',
  'candidates',
  'company',
  'etc',
  'ie',
  'eg',
  'either',
  'else',
  'employment',
  'ever',
  'every',
  'excellent',
  'get',
  'got',
  'great',
  'help',
  'including',
  'join',
  'looking',
  'lot',
  'lots',
  'many',
  'may',
  'might',
  'much',
  'must',
  'need',
  'needed',
  'needs',
  'often',
  'ok',
  'okay',
  'one',
  'ones',
  'opportunity',
  'preferred',
  'required',
  'requirement',
  'requirements',
  'responsibilities',
  'responsibility',
  'role',
  'shall',
  'since',
  'still',
  'sure',
  'take',
  'taking',
  'they',
  'thing',
  'things',
  'think',
  'time',
  'team',
  'various',
  'want',
  'wanted',
  'well',
  'whether',
  'work',
  'working',
  'yes',
  'you',
])

const TOKEN_RE = /[a-z][a-z0-9]*(?:[.-][a-z0-9]+|[+#]+)*/g

function tokenize(text: string): string[] {
  return text.toLowerCase().match(TOKEN_RE) ?? []
}

function isMeaningful(token: string): boolean {
  return token.length >= 2 && !STOPWORDS.has(token)
}

function sortKeywords(keywords: Keyword[]): Keyword[] {
  return keywords.sort((a, b) => b.count - a.count || b.term.length - a.term.length).slice(0, 40)
}

/**
 * Frequency-ranked keywords from free text: single words plus repeated two-word phrases,
 * lowercased, stopwords and short tokens dropped. Special characters inside a token
 * (`c++`, `c#`, `node.js`, `front-end`) survive the split.
 */
export function extractKeywords(text: string): Keyword[] {
  const tokens = tokenize(text)
  const counts = new Map<string, number>()

  tokens.forEach(token => {
    if (!isMeaningful(token)) return
    counts.set(token, (counts.get(token) ?? 0) + 1)
  })

  const phraseCounts = new Map<string, number>()
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const first = tokens[i]
    const second = tokens[i + 1]
    if (!first || !second || !isMeaningful(first) || !isMeaningful(second)) continue
    const phrase = `${first} ${second}`
    phraseCounts.set(phrase, (phraseCounts.get(phrase) ?? 0) + 1)
  }

  const keywords: Keyword[] = []
  counts.forEach((count, term) => keywords.push({ term, count }))
  phraseCounts.forEach((count, term) => {
    if (count >= 2) keywords.push({ term, count })
  })

  return sortKeywords(keywords)
}

function entryTexts(entry: Entry): string[] {
  if ('role' in entry) return [entry.role, entry.org, entry.loc, entry.desc, entry.link ?? '']
  return [entry.lang, entry.level]
}

/** Every visible piece of text on the resume, for keyword matching against a job description. */
export function resumeText(resume: Resume): string {
  const parts: string[] = [resume.personal.name, resume.personal.title]
  resume.personal.contacts.forEach(contact => parts.push(contact.label, contact.value))

  resume.sections.forEach(section => {
    if (!section.visible) return
    parts.push(section.title)

    if (section.type === 'summary') {
      parts.push(section.text)
      return
    }
    if (isTagSection(section)) {
      parts.push(section.skills)
      return
    }
    if (isMatrixSection(section)) {
      section.columns.forEach(column => parts.push(column.label))
      section.rows.forEach(row => row.cells.forEach(cell => parts.push(cell)))
      return
    }
    if (hasEntries(section)) {
      section.entries.forEach(entry => {
        if ('hidden' in entry && entry.hidden) return
        parts.push(...entryTexts(entry))
      })
    }
  })

  return parts.filter(Boolean).map(inlineText).join('\n')
}

function escapeRegExp(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function wordBoundaryPattern(term: string): RegExp {
  const boundary = '(?:^|[^a-z0-9+#.-])'
  const end = '(?:$|[^a-z0-9+#.-])'
  return new RegExp(`${boundary}${escapeRegExp(term)}${end}`, 'i')
}

/** Splits keywords into those found in `haystack` and those missing from it. */
export function matchKeywords(keywords: Keyword[], haystack: string): KeywordMatch {
  const present: Keyword[] = []
  const missing: Keyword[] = []
  keywords.forEach(keyword => {
    const pattern = wordBoundaryPattern(keyword.term)
    if (pattern.test(haystack)) present.push(keyword)
    else missing.push(keyword)
  })
  return { present, missing }
}
