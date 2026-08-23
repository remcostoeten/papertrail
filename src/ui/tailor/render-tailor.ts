import { draft, getState, library, persist } from '@/app/store'
import { migrate } from '@/core/state'
import { byId, clear, el } from '@/ui/dom/el'
import { extractKeywords, matchKeywords, resumeText } from '@/core/keywords'
import type { Keyword } from '@/core/keywords'
import { atsFindings } from '@/core/ats'
import type { AtsFinding, AtsSeverity } from '@/core/ats'
import { proofreadFindings } from '@/core/proofread'
import type { ProofFinding, ProofSeverity } from '@/core/proofread'
import { diffVariant } from '@/core/variant-diff'
import { APPLICATION_STAGES, applicationFromDraft, applicationTarget } from '@/core/application'
import type { Application, ApplicationStage, Draft, Resume } from '@/core/types'

let persistTimer: number | undefined

export function isTailorOpen(): boolean {
  return byId('tailorDrawer').classList.contains('open')
}

function scheduleDraftPersist(): void {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = window.setTimeout(() => {
    persist()
  }, 400)
}

function today(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function applicationField(label: string, control: HTMLElement): HTMLElement {
  return el('label', { class: 'tailor-application-field' }, [el('span', { text: label }), control])
}

function applicationEditor(entry: Draft): HTMLElement {
  const application: Application = applicationFromDraft(entry) ?? {
    company: '',
    role: '',
    url: '',
    stage: 'preparing',
    appliedAt: '',
    notes: '',
  }

  function save(): void {
    entry.application = application
    entry.target = applicationTarget(application) || undefined
    scheduleDraftPersist()
  }

  const company = el('input', {
    type: 'text',
    value: application.company,
    placeholder: 'e.g. Acme',
    autocomplete: 'organization',
    'aria-label': 'Company',
    oninput: (event: Event) => {
      application.company = (event.target as HTMLInputElement).value
      save()
    },
  })
  const role = el('input', {
    type: 'text',
    value: application.role,
    placeholder: 'e.g. Senior Frontend Engineer',
    'aria-label': 'Role',
    oninput: (event: Event) => {
      application.role = (event.target as HTMLInputElement).value
      save()
    },
  })
  const stage = el(
    'select',
    {
      'aria-label': 'Application stage',
      onchange: (event: Event) => {
        application.stage = (event.target as HTMLSelectElement).value as ApplicationStage
        if (application.stage === 'applied' && !application.appliedAt) {
          application.appliedAt = today()
          appliedAt.value = application.appliedAt
        }
        save()
      },
    },
    APPLICATION_STAGES.map(option =>
      el('option', {
        value: option.value,
        text: option.label,
        selected: option.value === application.stage,
      }),
    ),
  )
  const appliedAt = el('input', {
    type: 'date',
    value: application.appliedAt,
    'aria-label': 'Applied date',
    onchange: (event: Event) => {
      application.appliedAt = (event.target as HTMLInputElement).value
      save()
    },
  })
  const url = el('input', {
    type: 'url',
    value: application.url,
    placeholder: 'https://…',
    inputmode: 'url',
    'aria-label': 'Job URL',
    oninput: (event: Event) => {
      application.url = (event.target as HTMLInputElement).value
      save()
    },
  })
  const notes = el('textarea', {
    rows: 4,
    placeholder: 'Contacts, next steps, interview notes…',
    'aria-label': 'Application notes',
    oninput: (event: Event) => {
      application.notes = (event.target as HTMLTextAreaElement).value
      save()
    },
  })
  notes.value = application.notes

  return el('section', { class: 'group tailor-application' }, [
    el('label', { text: 'Application' }),
    el('div', { class: 'tailor-application-grid' }, [
      applicationField('Company', company),
      applicationField('Role', role),
      applicationField('Stage', stage),
      applicationField('Applied', appliedAt),
      applicationField('Job URL', url),
    ]),
    applicationField('Notes', notes),
  ])
}

function keywordChip(keyword: Keyword, kind: 'present' | 'missing'): HTMLElement {
  return el('span', { class: `tailor-chip ${kind}`, text: keyword.term })
}

function keywordGroup(
  label: string,
  keywords: Keyword[],
  kind: 'present' | 'missing',
): HTMLElement | null {
  if (!keywords.length) return null
  return el('div', { class: 'tailor-keyword-group' }, [
    el('p', { class: 'tailor-keyword-label', text: label }),
    el(
      'div',
      { class: 'tailor-chips' },
      keywords.map(keyword => keywordChip(keyword, kind)),
    ),
  ])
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

  wrap.appendChild(
    el('p', {
      class: 'tailor-coverage',
      text: `${present.length} of ${keywords.length} possible terms already appear`,
    }),
  )
  wrap.appendChild(
    el('p', {
      class: 'tailor-match-note',
      text: 'This compares wording only. It does not measure experience or predict screening.',
    }),
  )
  const presentGroup = keywordGroup('Already in your resume', present, 'present')
  const missingGroup = keywordGroup('Worth reviewing', missing, 'missing')
  if (presentGroup) wrap.appendChild(presentGroup)
  if (missingGroup) wrap.appendChild(missingGroup)
  return wrap
}

function renderAdvice(state: Resume, jobText: string): HTMLElement {
  const keywords = extractKeywords(jobText)
  const { missing } = matchKeywords(keywords, resumeText(state))
  const body = keywords.length
    ? missing.length
      ? 'Only add a missing term when you can support it with real experience. Then move the strongest relevant result higher in the resume.'
      : 'The terminology is covered. Make the strongest relevant result easy to spot near the top of the resume.'
    : 'Paste the job description, then use its core requirements to decide which truthful accomplishments deserve the most space.'

  const panel = el(
    'aside',
    { class: 'tailor-advice-panel', 'aria-label': 'Resume tips', hidden: true },
    [
      el('p', { class: 'tailor-advice-label', text: 'Tailoring tip' }),
      el('p', { class: 'tailor-advice-copy', text: body }),
      el('ul', { class: 'tailor-advice-list' }, [
        el('li', {
          text: 'Keep roles that support the application; omit older or unrelated work when it adds little.',
        }),
        el('li', { text: 'Show outcomes and scope, not a list of responsibilities.' }),
        el('li', {
          text: 'Use the job’s language only when it truthfully describes your experience.',
        }),
      ]),
      el('p', {
        class: 'tailor-advice-note',
        text: 'A keyword match is a checklist, not a hiring prediction.',
      }),
    ],
  )
  const button = el('button', {
    type: 'button',
    class: 'tailor-advice-trigger',
    'aria-expanded': 'false',
    onclick: () => {
      const open = panel.hidden
      panel.hidden = !open
      button.setAttribute('aria-expanded', String(open))
    },
    text: 'Resume tips',
  })

  return el('div', { class: 'tailor-advice' }, [button, panel])
}

const SEVERITY_LABEL: Record<AtsSeverity, string> = {
  blocker: 'Fix',
  warning: 'Check',
  note: 'Note',
}

function findingTarget(finding: AtsFinding, state: Resume): string | null {
  if (finding.sectionId) return finding.sectionId
  if (['no-name', 'no-email', 'no-phone', 'photo'].includes(finding.id)) return 'personal'
  if (['sidebar-layout', 'ledger-layout'].includes(finding.id)) return 'appearance'
  if (finding.id === 'no-experience') return 'add-section'
  if (finding.id === 'unparseable-dates') {
    return (
      state.sections.find(section => section.visible && section.type === 'experience')?.id ?? null
    )
  }
  return null
}

function findingActionLabel(target: string): string {
  if (target === 'appearance') return 'Change template'
  if (target === 'personal') return 'Edit details'
  if (target === 'add-section') return 'Add experience'
  return 'Edit section'
}

function openFindingTarget(target: string): void {
  byId('tailorDrawer').classList.remove('open')
  byId('tailorBtn').setAttribute('aria-expanded', 'false')
  if (target === 'appearance') {
    byId<HTMLButtonElement>('customizeBtn').click()
    return
  }
  const navItem = Array.from(document.querySelectorAll<HTMLElement>('[data-nav-for]')).find(
    item => item.dataset.navFor === target,
  )
  navItem?.querySelector<HTMLButtonElement>('button')?.click()
}

function findingRow(finding: AtsFinding, state: Resume): HTMLElement {
  const target = findingTarget(finding, state)
  return el('li', { class: `tailor-finding ${finding.severity}` }, [
    el('span', { class: 'tailor-badge', text: SEVERITY_LABEL[finding.severity] }),
    el('div', {}, [
      el('p', { class: 'tailor-finding-title', text: finding.title }),
      el('p', { class: 'tailor-muted', text: finding.detail }),
      target
        ? el('button', {
            type: 'button',
            class: 'tailor-finding-action',
            text: findingActionLabel(target),
            onclick: () => openFindingTarget(target),
          })
        : null,
    ]),
  ])
}

const PROOF_LABEL: Record<ProofSeverity, string> = {
  error: 'Fix',
  warning: 'Check',
  note: 'Note',
}

const PROOF_CLASS: Record<ProofSeverity, string> = {
  error: 'blocker',
  warning: 'warning',
  note: 'note',
}

function proofRow(finding: ProofFinding): HTMLElement {
  return el('li', { class: `tailor-finding ${PROOF_CLASS[finding.severity]}` }, [
    el('span', { class: 'tailor-badge', text: PROOF_LABEL[finding.severity] }),
    el('div', {}, [
      el('p', { class: 'tailor-finding-title', text: finding.title }),
      el('p', { class: 'tailor-muted', text: finding.detail }),
      finding.quote ? el('p', { class: 'tailor-quote', text: finding.quote }) : null,
      finding.sectionId
        ? el('button', {
            type: 'button',
            class: 'tailor-finding-action',
            text: 'Edit section',
            onclick: () => openFindingTarget(finding.sectionId ?? ''),
          })
        : null,
    ]),
  ])
}

function renderProofread(state: Resume): HTMLElement {
  const wrap = el('div', { class: 'group tailor-proofread' }, [
    el('label', { text: 'Wording' }),
    el('p', {
      class: 'tailor-section-note',
      text: 'Typos and inconsistencies in the visible text. Nothing here is rewritten for you.',
    }),
  ])
  const findings = proofreadFindings(state)

  if (findings.length) {
    wrap.appendChild(el('ul', { class: 'tailor-findings' }, findings.map(proofRow)))
  } else {
    wrap.appendChild(el('p', { class: 'tailor-clear', text: 'Nothing caught in the wording.' }))
  }
  return wrap
}

async function loadPdfReadback(state: Resume, name: string, output: HTMLElement): Promise<void> {
  try {
    const [{ renderPdf }, { readPdfText }] = await Promise.all([
      import('@/pdf/render-pdf'),
      import('@/import/pdf/index'),
    ])
    const bytes = await renderPdf(state, name)
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
    const { blocks } = await readPdfText(buffer)
    output.textContent = blocks
      .map(block => block.text)
      .filter(Boolean)
      .join('\n')
  } catch (error) {
    output.textContent = `Could not read the exported PDF: ${(error as Error).message}`
  }
}

function pdfReadback(state: Resume, name: string): HTMLElement {
  const output = el('pre', {
    text: 'Open this section to read back the exported PDF.',
    'aria-live': 'polite',
  })
  const details = el('details', { class: 'tailor-parsed' }, [
    el('summary', { text: 'PDF text read-back' }),
    el('p', {
      class: 'tailor-parsed-note',
      text: 'Recovered from Papertrail’s exported PDF. Hiring systems may group the text differently.',
    }),
    output,
  ])
  details.addEventListener('toggle', () => {
    if (!details.open || details.dataset.loaded) return
    details.dataset.loaded = 'true'
    output.textContent = 'Reading exported PDF…'
    void loadPdfReadback(structuredClone(state), name, output)
  })
  return details
}

function renderStructure(state: Resume, name: string): HTMLElement {
  const wrap = el('div', { class: 'group tailor-structure' }, [
    el('label', { text: 'Compatibility' }),
    el('p', {
      class: 'tailor-section-note',
      text: 'Checks common extraction problems. It cannot predict a hiring decision.',
    }),
  ])
  const findings = atsFindings(state)

  if (findings.length) {
    wrap.appendChild(
      el(
        'ul',
        { class: 'tailor-findings' },
        findings.map(finding => findingRow(finding, state)),
      ),
    )
  } else {
    wrap.appendChild(
      el('p', {
        class: 'tailor-clear',
        text: 'No obvious compatibility problems found.',
      }),
    )
  }

  wrap.appendChild(pdfReadback(state, name))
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

  body.appendChild(applicationEditor(entry))

  let matchSlot = renderMatch(state, entry.jobText ?? '')
  let adviceSlot = renderAdvice(state, entry.jobText ?? '')

  const textarea = el('textarea', {
    class: 'tailor-textarea',
    rows: 8,
    'aria-label': 'Job description',
    placeholder: 'Paste the job description',
  })
  textarea.value = entry.jobText ?? ''
  textarea.addEventListener('input', () => {
    entry.jobText = textarea.value
    scheduleDraftPersist()
    const next = renderMatch(state, textarea.value)
    matchSlot.replaceWith(next)
    matchSlot = next
    const nextAdvice = renderAdvice(state, textarea.value)
    adviceSlot.replaceWith(nextAdvice)
    adviceSlot = nextAdvice
  })

  body.appendChild(
    el('div', { class: 'group' }, [el('label', { text: 'Job description' }), textarea]),
  )
  body.appendChild(matchSlot)
  body.appendChild(adviceSlot)
  body.appendChild(renderProofread(state))
  body.appendChild(renderStructure(state, entry.name || state.personal.name || 'resume'))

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
