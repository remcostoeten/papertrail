import { MESSAGES, type MessageKey } from '@/i18n/messages'
import { noop } from '@/shared/noop'

export type Locale = 'en' | 'nl'

export type MessageParams = Record<string, string | number>

type Listener = (locale: Locale) => void

export const LOCALES: readonly Locale[] = ['en', 'nl']

const STORAGE_KEY = 'papertrail:locale'

/** Mirrors the stored choice for the Worker, which renders the page in it before any script runs. */
const COOKIE = 'papertrail_locale'

const listeners = new Set<Listener>()

let current: Locale | null = null

function isLocale(value: unknown): value is Locale {
    return value === 'en' || value === 'nl'
}

function servedLocale(): Locale | null {
    const value = document.documentElement.dataset.serverLocale
    return isLocale(value) ? value : null
}

function writeCookie(locale: Locale): void {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
}

function storedLocale(): Locale | null {
    try {
        const value = localStorage.getItem(STORAGE_KEY)
        return isLocale(value) ? value : null
    } catch {
        noop()
        return null
    }
}

function browserLocale(): Locale {
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language]
    const preferred = languages.find(language => /^(en|nl)\b/i.test(language ?? ''))
    return preferred?.toLowerCase().startsWith('nl') ? 'nl' : 'en'
}

/**
 * The active locale: the language the server rendered the page in wins, since the URL chose
 * it, then a stored choice, then the browser's first English or Dutch preference. A stored
 * choice the server did not honour means its cookie went missing, so it is written back for
 * the next load.
 */
export function getLocale(): Locale {
    if (current) return current
    const stored = storedLocale()
    const served = servedLocale()
    if (stored && served && stored !== served) writeCookie(stored)
    current = served ?? stored ?? browserLocale()
    return current
}

/** BCP 47 tag for `Intl` and `toLocale*String`, so dates follow the interface language. */
export function localeTag(locale: Locale = getLocale()): string {
    return locale === 'nl' ? 'nl-NL' : 'en-GB'
}

/** Persists the choice, updates `<html lang>` and notifies subscribers; a no-op when unchanged. */
export function setLocale(locale: Locale): void {
    if (locale === getLocale()) return
    current = locale
    try {
        localStorage.setItem(STORAGE_KEY, locale)
    } catch {
        noop()
    }
    writeCookie(locale)
    document.documentElement.lang = locale
    listeners.forEach(listener => listener(locale))
}

/** Subscribes to locale changes; returns the unsubscribe function. */
export function onLocaleChange(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

/** Looks up a message in the active locale and fills `{name}` placeholders from `params`. */
export function t(key: MessageKey, params?: MessageParams): string {
    const template: string = MESSAGES[getLocale()][key]
    if (!params) return template
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in params ? String(params[name]) : match
    )
}

/** Picks the `one` or `other` message for `count`, with `{count}` available as a placeholder. */
export function plural(
    count: number,
    one: MessageKey,
    other: MessageKey,
    params?: MessageParams
): string {
    return t(count === 1 ? one : other, { count, ...params })
}

/** For tests: forgets the resolved locale so the next read detects it again. */
export function resetLocale(): void {
    current = null
    listeners.clear()
}
