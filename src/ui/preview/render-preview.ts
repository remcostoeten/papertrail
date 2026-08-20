import { FONTS, SIZES, SPACING } from '@/core/constants'
import { byId, el } from '@/ui/dom/el'
import { geometryOf } from '@/pdf/page'
import { inSidebar } from '@/shared/columns'
import { safeHref, toRichHtml } from '@/shared/sanitize'
import type { DetailEntry, Resume, Section } from '@/core/types'
import { measureFit } from './measure-fit'

const STANDARD_LABELS = new Set([
  'email',
  'phone',
  'location',
  'website',
  'linkedin',
  'github',
  'extra',
  '',
])

function splitList(raw: string, separator: string): string[] {
  return raw
    .split(separator)
    .map(x => x.trim())
    .filter(Boolean)
}

function entryNode(entry: DetailEntry): HTMLElement {
  const dates = [entry.start, entry.end].filter(Boolean).join(' — ')
  const sub = [entry.org, entry.loc].filter(Boolean).join(' · ')
  const href = safeHref(entry.link ?? '')

  return el('div', { class: 'r-entry' }, [
    el('div', { class: 'r-entry-head' }, [
      el('strong', { text: entry.role || 'Untitled' }),
      dates ? el('span', { class: 'r-dates', text: dates }) : null,
    ]),
    sub ? el('div', { class: 'r-sub', text: sub }) : null,
    href
      ? el('div', { class: 'r-link' }, [
          el('a', { href, text: (entry.link ?? '').replace(/^https?:\/\//, '') }),
        ])
      : null,
    entry.desc ? el('div', { class: 'r-desc', html: toRichHtml(entry.desc) }) : null,
  ])
}

function sectionNode(sec: Section, state: Resume): HTMLElement {
  const body = el('div', { class: 'r-sec-body' })

  if (sec.type === 'summary') {
    body.appendChild(el('div', { class: 'r-summary', html: toRichHtml(sec.text) }))
  } else if (sec.type === 'skills') {
    const items = splitList(sec.skills, ',')
    if (items.length) {
      if (state.settings.template === 'plain') {
        body.appendChild(el('p', { class: 'r-inline-list', text: items.join(', ') }))
      } else {
        body.appendChild(
          el(
            'ul',
            { class: 'r-skills' },
            items.map(skill => el('li', { text: skill })),
          ),
        )
      }
    } else {
      body.appendChild(el('p', { class: 'r-empty', text: 'Add skills in the editor' }))
    }
  } else if (sec.type === 'interests') {
    const bits = splitList(sec.skills, ',')
    body.appendChild(
      bits.length
        ? el('p', { class: 'r-inline-list', text: bits.join(' · ') })
        : el('p', { class: 'r-empty', text: 'Add items in the editor' }),
    )
  } else if (sec.type === 'languages') {
    const langs = sec.entries.filter(x => x.lang)
    if (!langs.length) {
      body.appendChild(el('p', { class: 'r-empty', text: 'Add a language in the editor' }))
    }
    langs.forEach(entry => {
      if (state.settings.template === 'plain') {
        body.appendChild(
          el('p', {
            class: 'r-inline-list',
            text: entry.lang + (entry.level ? ` — ${entry.level}` : ''),
          }),
        )
        return
      }
      body.appendChild(
        el('div', { class: 'r-lang' }, [
          el('strong', { text: entry.lang }),
          entry.level ? el('em', { text: entry.level }) : null,
        ]),
      )
    })
  } else {
    const entries = sec.entries.filter(entry => !entry.hidden)
    if (!entries.length) {
      body.appendChild(el('p', { class: 'r-empty', text: 'Add an entry in the editor' }))
    }
    entries.forEach(entry => body.appendChild(entryNode(entry)))
  }

  return el('section', { class: 'r-section' }, [el('h3', { text: sec.title || ' ' }), body])
}

export function renderPreview(state: Resume): void {
  const sheet = byId('sheet')
  const s = state.settings
  const fonts = FONTS[s.font] || FONTS.serif
  const geo = geometryOf(s)

  sheet.style.setProperty('--r-accent', s.accent)
  sheet.style.setProperty('--r-head', fonts.head)
  sheet.style.setProperty('--r-body', fonts.body)
  sheet.style.setProperty('--fs', String(SIZES[s.size] || 1))
  sheet.style.setProperty('--sp', String(SPACING[s.spacing] || 1))
  // Percentage padding resolves against width, so both axes divide by the page width.
  sheet.style.setProperty('--pad-x', `${(geo.ml / geo.w) * 100}%`)
  sheet.style.setProperty('--pad-y', `${(geo.mt / geo.w) * 100}%`)
  sheet.style.setProperty('--page-ratio', `${geo.w} / ${geo.h}`)
  sheet.setAttribute('data-template', s.template || 'classic')
  sheet.setAttribute('lang', s.lang || 'en')

  sheet.innerHTML = ''
  const p = state.personal

  const header = el('header', { class: 'r-header' })
  const headText = el('div', { class: 'r-head-text' })
  headText.appendChild(el('h1', { class: 'r-name', text: p.name || 'Your Name' }))
  if (p.title) headText.appendChild(el('p', { class: 'r-title', text: p.title }))
  header.appendChild(headText)

  const contactBits = p.contacts.filter(c => c.value)
  const contact = contactBits.length
    ? el(
        'div',
        { class: 'r-contact' },
        contactBits.map(c => {
          const labelKey = c.label.trim().toLowerCase()
          const text = STANDARD_LABELS.has(labelKey) ? c.value : `${c.label.trim()}: ${c.value}`
          return el('span', { text })
        }),
      )
    : null

  const visible = state.sections.filter(sec => sec.visible)

  if ((s.template || 'classic') === 'split') {
    sheet.appendChild(header)
    const side = el('aside', { class: 'r-side' })
    const main = el('div', { class: 'r-main' })

    if (p.photo) {
      side.appendChild(
        el('img', { class: 'r-photo', src: p.photo, alt: `Photograph of ${p.name || 'you'}` }),
      )
    }
    if (contact) {
      const contactSection = el('section', { class: 'r-section' }, [el('h3', { text: 'Contact' })])
      contact.style.flexDirection = 'column'
      contact.style.gap = '.35em'
      contact.style.marginTop = '0'
      contactSection.appendChild(contact)
      side.appendChild(contactSection)
    }

    visible.forEach(sec => {
      ;(inSidebar(sec) ? side : main).appendChild(sectionNode(sec, state))
    })
    sheet.appendChild(el('div', { class: 'r-cols' }, [side, main]))
  } else {
    if (contact) headText.appendChild(contact)
    if (p.photo) {
      header.classList.add('has-photo')
      header.appendChild(
        el('img', { class: 'r-photo', src: p.photo, alt: `Photograph of ${p.name || 'you'}` }),
      )
    }
    sheet.appendChild(header)
    visible.forEach(sec => sheet.appendChild(sectionNode(sec, state)))
  }

  measureFit(state)
}
