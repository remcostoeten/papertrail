import { inlineText, toRichHtml } from '@/shared/sanitize'
import { hasEntries, isMatrixSection, isTagSection } from '@/core/types'
import { tableText } from '@/core/table'
import type { Resume } from '@/core/types'
import { unsupportedIn } from './fonts'
import type { Face } from './fonts'

function stripHtml(html: string): string {
    const host = document.createElement('div')
    host.innerHTML = toRichHtml(html)
    return host.textContent ?? ''
}

/** Every piece of author-supplied text that reaches the page. */
export function resumeText(state: Resume): string {
    const parts: string[] = [state.personal.name, state.personal.title]
    state.personal.contacts.forEach(c => parts.push(c.label, c.value))

    state.sections.forEach(section => {
        parts.push(section.title)
        if (section.type === 'summary') parts.push(stripHtml(section.text))
        else if (isTagSection(section)) parts.push(section.skills)
        else if (isMatrixSection(section)) {
            tableText(section).forEach(text => parts.push(text))
        } else if (hasEntries(section)) {
            section.entries.forEach(entry => {
                if ('lang' in entry) {
                    parts.push(entry.lang, entry.level)
                    return
                }
                parts.push(
                    entry.role,
                    entry.org,
                    entry.loc,
                    entry.start,
                    entry.end,
                    entry.link ?? ''
                )
                parts.push(stripHtml(entry.desc))
            })
        }
    })
    return parts.filter(Boolean).map(inlineText).join(' ')
}

/**
 * Characters the embedded fonts have no glyph for. The vendored faces cover Latin
 * scripts; anything outside that would export as a blank box, so the UI says so first.
 */
export function missingCharacters(state: Resume, face: Face): string[] {
    return unsupportedIn(face, resumeText(state)).map(code => String.fromCodePoint(code))
}
