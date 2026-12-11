import { byId, el } from '@/ui/dom/el'
import { getLocale, t, type Locale } from '@/i18n/locale'
import { translateImportMessage } from './import-messages'

let labelledLocale: Locale | null = null
let importWarnings: string[] = []

const liveMessages = new Map<string, () => string>()

/** Sets a status line and remembers how to word it, so a language switch can reword it in place. */
export function say(id: string, message: (() => string) | null): void {
    if (message) liveMessages.set(id, message)
    else liveMessages.delete(id)
    byId(id).textContent = message?.() ?? ''
}

export function relabelMessages(): void {
    const locale = getLocale()
    if (locale === labelledLocale) return
    labelledLocale = locale
    liveMessages.forEach((message, id) => {
        byId(id).textContent = message()
    })
    if (importWarnings.length) showImportWarnings(importWarnings)
}

export function showImportWarnings(warnings: string[]): void {
    importWarnings = warnings
    const importNote = byId('importNote')
    if (!warnings.length) {
        importNote.replaceChildren()
        return
    }
    const list = el(
        'ul',
        null,
        warnings.map(warning => el('li', { text: translateImportMessage(warning) }))
    )
    if (warnings.length <= 3) {
        importNote.replaceChildren(el('div', { text: t('library.importedCheck') }), list)
        return
    }
    importNote.replaceChildren(
        el('details', { class: 'import-warnings' }, [
            el('summary', {
                text: t('library.importedCheckCount', { count: warnings.length })
            }),
            list
        ])
    )
}
