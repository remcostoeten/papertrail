import type { Section } from '@/core/types'

/** Section types that default to the sidebar when the author has not chosen. */
const SIDEBAR_BY_DEFAULT = new Set(['skills', 'languages', 'interests'])

/** Where a section belongs on the two-column templates, honouring an explicit choice. */
export function inSidebar(section: Section): boolean {
    const choice = section.column ?? 'auto'
    if (choice === 'side') return true
    if (choice === 'main') return false
    return SIDEBAR_BY_DEFAULT.has(section.type)
}
