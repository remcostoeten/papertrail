import { t } from '@/i18n/locale'
import { en } from '@/i18n/messages/library'
import { type MessageKey } from '@/i18n/messages'

type Pattern = { key: MessageKey; match: RegExp }

function patternOf(template: string): RegExp {
    const source = template
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\\\{(\w+)\\\}/g, '(?<$1>.+?)')
    return new RegExp(`^${source}$`)
}

let patterns: Pattern[] | null = null

function importPatterns(): Pattern[] {
    patterns ??= (Object.keys(en) as (keyof typeof en)[])
        .filter(key => key.startsWith('library.import.'))
        .map(key => ({ key, match: patternOf(en[key]) }))
    return patterns
}

/**
 * Translates an error or warning raised by the DOM-free importers. They speak English so they
 * stay locale-free; the English dictionary doubles as the pattern list, and anything unknown
 * passes through unchanged.
 */
export function translateImportMessage(message: string): string {
    for (const { key, match } of importPatterns()) {
        const found = match.exec(message)
        if (found) return t(key, found.groups)
    }
    return message
}
