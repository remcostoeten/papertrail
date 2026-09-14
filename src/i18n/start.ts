import { getLocale, onLocaleChange } from '@/i18n/locale'
import { translateDom } from '@/i18n/translate-dom'
import { mountLocaleToggles } from '@/ui/dom/locale-toggle'

/**
 * Boots i18n for a page: sets `<html lang>`, translates the static markup, mounts the
 * toggles, and re-translates on every switch. Pages with dynamic UI subscribe on top.
 */
export function startI18n(): void {
    document.documentElement.lang = getLocale()
    mountLocaleToggles()
    translateDom()
    onLocaleChange(() => translateDom())
}
