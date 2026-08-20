import { draft, getState, library, persist } from '@/app/store'
import { refreshAll } from '@/app/refresh'
import { migrate } from '@/core/state'
import { byId, clear, el } from '@/ui/dom/el'
import { extractKeywords, matchKeywords, resumeText } from '@/core/keywords'
import type { Keyword } from '@/core/keywords'
import { atsFindings, parsedText } from '@/core/ats'
import type { AtsFinding, AtsSeverity } from '@/core/ats'
import { diffVariant } from '@/core/variant-diff'
import type { Draft, Resume, SkillsSection } from '@/core/types'

let jobTextTimer: number | undefined

export function isTailorOpen(): boolean {
  return byId('tailorDrawer').classList.contains('open')
}

function scheduleJobTextPersist(): void {
  if (jobTextTimer) clearTimeout(jobTextTimer)
  jobTextTimer = window.setTimeout(() => {
    persist()
  }, 400)
}

function firstVisibleSkillsSection(state: Resume): SkillsSection | undefined {
  return state.sections.find(
    (section): section is SkillsSection => section.type === 'skills' && section.visible,
  )
}

function addKeywordToSkills(section: SkillsSection, term: string): void {
  const trimmed = section.skills.trim()
  section.skills = trimmed ? `${trimmed}, ${term}` : term
  persist()
  refreshAll()
}

function keywordChip(
  keyword: Keyword,
  kind: 'present' | 'missing',
  skillsSection: SkillsSection | undefined,
): HTMLElement {
  if (kind === 'present') {
    return el('span', { class: 'tailor-chip present', text: keyword.term })
  }
  if (!skillsSection) {
    return el('span', {
      class: 'tailor-chip missing',
      'data-tip': 'No skills section to add this to',
      text: keyword.term,
    })
  }
  return el('button', {
    type: 'button',
    class: 'tailor-chip missing',
    'data-tip': `Add "${keyword.term}" to ${skillsSection.title || 'Skills'}`,
    text: keyword.term,
    onclick: () => addKeywordToSkills(skillsSection, keyword.term),
  })
}

function renderMatch(state: Resume, jobText: string): HTMLElement {
  const wrap = el('div', { class: 'group tailor-match' }, [el('label', { text: 'Keyword match' })])
  const keywords = extractKeywords(jobText)

  if (!keywords.length) {
    wrap.appendChild(
      el('p', { class: 'tailor-muted', text: 'Paste a job description to see keyword matches.' }),
    )
    return wrap
  }

  const { present, missing } = matchKeywords(keywords, resumeText(state))
  const skillsSection = firstVisibleSkillsSection(state)

  wrap.appendChild(
    el('p', {
      class: 'tailor-coverage',
      text: `${present.length} of ${keywords.length} keywords found`,
    }),
  )
  wrap.appendChild(
    el(
      'div',
      { class: 'tailor-chips' },
      present.map(keyword => keywordChip(keyword, 'present', skillsSection)),
    ),
  )
  wrap.appendChild(
    el(
      'div',
      { class: 'tailor-chips' },
      missing.map(keyword => keywordChip(keyword, 'missing', skillsSection)),
    ),
  )
  return wrap
}

const SEVERITY_LABEL: Record<AtsSeverity, string> = {
  blocker: 'Blocker',
  warning: 'Risk',
  note: 'Note',
}

function findingRow(finding: AtsFinding): HTMLElement {
  return el('li', { class: `tailor-finding ${finding.severity}` }, [
    el('span', { class: 'tailor-badge', text: SEVERITY_LABEL[finding.severity] }),
    el('div', {}, [
      el('p', { class: 'tailor-finding-title', text: finding.title }),
      el('p', { class: 'tailor-muted', text: finding.detail }),
    ]),
  ])
}

function renderStructure(state: Resume): HTMLElement {
  const wrap = el('div', { class: 'group tailor-structure' }, [el('label', { text: 'Parsing' })])
  const findings = atsFindings(state)

  if (findings.length) {
    wrap.appendChild(el('ul', { class: 'tailor-findings' }, findings.map(findingRow)))
  } else {
    wrap.appendChild(
      el('p', {
        class: 'tailor-clear',
        text: 'Nothing structural to fix — the export should parse cleanly.',
      }),
    )
  }

  wrap.appendChild(
    el('details', { class: 'tailor-parsed' }, [
      el('summary', { text: 'What the parser reads' }),
      el('pre', { text: parsedText(state) }),
    ]),
  )
  return wrap
}

function diffLines(entry: Draft, base: Draft): string[] {
  const diff = diffVariant(migrate(base.data), migrate(entry.data))
  const lines: string[] = []
  if (diff.hiddenEntries.length) lines.push(`Hidden here: ${diff.hiddenEntries.join(', ')}`)
  if (diff.sectionsAdded.length) lines.push(`Added sections: ${diff.sectionsAdded.join(', ')}`)
  if (diff.sectionsRemoved.length)
    lines.push(`Removed sections: ${diff.sectionsRemoved.join(', ')}`)
  if (diff.sectionsHidden.length) lines.push(`Hidden sections: ${diff.sectionsHidden.join(', ')}`)
  lines.push(`${diff.changedEntries} ${diff.changedEntries === 1 ? 'entry' : 'entries'} edited`)
  return lines
}

function renderCompare(entry: Draft): HTMLElement | null {
  if (!entry.baseId) return null
  const wrap = el('div', { class: 'group tailor-compare' }, [
    el('label', { text: 'Compared with base' }),
  ])
  const base = library.drafts.find(candidate => candidate.id === entry.baseId)
  if (!base) {
    wrap.appendChild(el('p', { class: 'tailor-muted', text: 'Base draft removed.' }))
    return wrap
  }
  wrap.appendChild(
    el('p', { class: 'tailor-muted', text: `Tailored from “${base.name || 'Untitled'}”` }),
  )
  diffLines(entry, base).forEach(line => {
    wrap.appendChild(el('p', { class: 'tailor-diff-line', text: line }))
  })
  return wrap
}

/** Redraws the drawer's contents. Cheap to call whenever the app refreshes — it bails
 * immediately unless the drawer is actually open. */
export function renderTailor(): void {
  if (!isTailorOpen()) return
  const body = byId('tailorBody')
  clear(body)

  const entry = draft()
  const state = getState()

  if (entry.target) {
    body.appendChild(el('p', { class: 'tailor-target', text: `Targeting: ${entry.target}` }))
  }

  let matchSlot = renderMatch(state, entry.jobText ?? '')

  const textarea = el('textarea', {
    class: 'tailor-textarea',
    rows: 8,
    'aria-label': 'Job description',
    placeholder: 'Paste the job description',
  })
  textarea.value = entry.jobText ?? ''
  textarea.addEventListener('input', () => {
    entry.jobText = textarea.value
    scheduleJobTextPersist()
    const next = renderMatch(state, textarea.value)
    matchSlot.replaceWith(next)
    matchSlot = next
  })

  body.appendChild(
    el('div', { class: 'group' }, [el('label', { text: 'Job description' }), textarea]),
  )
  body.appendChild(matchSlot)
  body.appendChild(renderStructure(state))

  const compare = renderCompare(entry)
  if (compare) body.appendChild(compare)
}

export function openTailorDrawer(): void {
  byId('tailorDrawer').classList.add('open')
  byId('tailorBtn').setAttribute('aria-expanded', 'true')
  renderTailor()
}

export function wireTailor(): void {
  byId('tailorBtn').addEventListener('click', () => renderTailor())
}
