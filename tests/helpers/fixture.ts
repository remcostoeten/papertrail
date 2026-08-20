import { defaultResume } from '@/core/state'
import type { Resume, Settings } from '@/core/types'

/**
 * The default resume with settings pinned, so a golden file only changes when the PDF
 * writer changes. Section and entry ids are random but never reach the output.
 */
export function fixture(settings: Partial<Settings>): Resume {
  const resume = defaultResume()
  return { ...resume, settings: { ...resume.settings, ...settings } }
}

/** Exercises the rich-text path: bold, italic, a link, and a bullet list. */
export function withRichText(resume: Resume): Resume {
  const sections = resume.sections.map(section => {
    if (section.type !== 'summary') return section
    return {
      ...section,
      text:
        '<p>Frontend developer with <b>six years</b> of <i>production</i> experience. ' +
        'Portfolio at <a href="https://example.com/work">example.com/work</a>.</p>' +
        '<ul><li>Shipped a design system used by five teams.</li>' +
        '<li>Cut page load from 4.2s to 1.1s.</li></ul>',
    }
  })
  return { ...resume, sections }
}
