import { LOCALES, getLocale, onLocaleChange, setLocale, t, type Locale } from '@/i18n/locale'
import { el } from '@/ui/dom/el'

const NAMES: Record<Locale, string> = { en: 'English', nl: 'Nederlands' }

/**
 * The EN/NL switch. Each option is labelled in its own language, so a reader who cannot
 * follow the current one still finds theirs.
 */
export function buildLocaleToggle(): HTMLElement {
    const buttons = LOCALES.map(locale =>
        el('button', {
            type: 'button',
            class: 'locale-option',
            lang: locale,
            'aria-label': NAMES[locale],
            'data-tip': NAMES[locale],
            'aria-pressed': String(locale === getLocale()),
            text: locale.toUpperCase(),
            onclick: () => setLocale(locale)
        })
    )
    const group = el('div', { class: 'locale-toggle', role: 'group' }, buttons)

    function paint(): void {
        group.setAttribute('aria-label', t('common.language'))
        buttons.forEach((button, index) =>
            button.setAttribute('aria-pressed', String(LOCALES[index] === getLocale()))
        )
    }

    paint()
    onLocaleChange(paint)
    return group
}

/** Replaces every `[data-locale-toggle]` placeholder with a live toggle. */
export function mountLocaleToggles(root: ParentNode = document): void {
    root.querySelectorAll('[data-locale-toggle]').forEach(slot =>
        slot.replaceWith(buildLocaleToggle())
    )
}
