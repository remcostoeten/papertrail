import { track } from '@/analytics/track'
import { byId, clear, el } from '@/ui/dom/el'
import { showNotice } from '@/ui/dom/notice'
import { onLocaleChange, t } from '@/i18n/locale'
import { ACCOUNT_KEY } from '@/core/constants'
import { noop } from '@/shared/noop'
import { apiRequest, apiUrl } from '@/storage/api'
import type { Library } from '@/core/types'

type Account = {
    email: string
    name: string
    picture?: string
}

type AccountState = 'pending' | 'signed-in' | 'signed-out'

type Provider = 'google' | 'github' | 'email'

type OAuthProvider = Exclude<Provider, 'email'>

const providerNames: Record<OAuthProvider, string> = {
    google: 'Google',
    github: 'GitHub'
}

let account: Account | null = null
let state: AccountState = 'pending'
let providers: Provider[] = []
let syncTimer: number | undefined
let pendingLibrary: Library | null = null
let fetchedAt = 0
let fetching = false
const accountListeners = new Set<() => void>()

function readCachedAccount(): Account | null {
    try {
        const raw = localStorage.getItem(ACCOUNT_KEY)
        if (!raw) return null
        const cached = JSON.parse(raw) as Account | null
        return cached?.email ? cached : null
    } catch {
        noop()
        return null
    }
}

function writeCachedAccount(next: Account | null): void {
    try {
        if (next) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(next))
        else localStorage.removeItem(ACCOUNT_KEY)
    } catch {
        noop()
    }
}

function initials(next: Account): string {
    const words = (next.name.trim() || next.email.trim()).split(/\s+/).filter(Boolean)
    const first = words[0]
    if (!first) return '?'
    const last = words.length > 1 ? words[words.length - 1] : undefined
    if (!last) return first.slice(0, 2).toUpperCase()
    return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase()
}

function renderAvatar(next: Account): void {
    const node = byId('accountAvatar')
    clear(node)
    node.setAttribute('data-fallback', initials(next))
    if (!next.picture) return

    const img = el('img', {
        src: next.picture,
        alt: '',
        referrerpolicy: 'no-referrer',
        onerror: () => img.remove()
    })
    node.appendChild(img)
}

/**
 * The link is sent to whatever address was typed, so the reply says only that it went — telling
 * an unknown address apart from a known one here would answer a question the server refuses to.
 */
function emailSignInForm(): HTMLElement {
    const input = el('input', {
        class: 'account-menu-input',
        type: 'email',
        name: 'email',
        required: true,
        autocomplete: 'email',
        placeholder: t('app.emailPlaceholder'),
        'aria-label': t('app.emailAddress')
    })

    const submit = el('button', {
        class: 'btn primary',
        type: 'submit',
        text: t('app.emailMeLink')
    })

    const form = el(
        'form',
        {
            class: 'account-menu-form',
            onsubmit: (event: SubmitEvent) => {
                event.preventDefault()
                const address = input.value.trim()
                if (!address) return
                submit.disabled = true
                void apiRequest('/api/auth/email', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ email: address })
                }).then(() => {
                    input.value = ''
                    submit.disabled = false
                    showNotice(t('app.checkInbox'))
                })
            }
        },
        [input, submit]
    )
    return form
}

function renderSignInMenu(): void {
    const menu = byId('signInMenu')
    clear(menu)
    providers.forEach(provider => {
        if (provider === 'email') return
        menu.appendChild(
            el('button', {
                class: 'account-menu-item',
                type: 'button',
                role: 'menuitem',
                text: t('app.continueWith', { provider: providerNames[provider] }),
                onclick: () => beginSignIn(provider)
            })
        )
    })

    if (!providers.includes('email')) return
    if (menu.childElementCount > 0) menu.appendChild(el('div', { class: 'account-menu-sep' }))
    menu.appendChild(emailSignInForm())
}

function renderAccount(): void {
    const trigger = byId<HTMLButtonElement>('accountBtn')
    const menu = byId('accountMenu')
    const signIn = byId<HTMLButtonElement>('signInBtn')
    const signedIn = account !== null

    byId('accountPending').hidden = state !== 'pending' || signedIn
    // No configured provider means the API is not reachable, so the button would only dead-end.
    signIn.hidden = state !== 'signed-out' || providers.length === 0
    if (signIn.hidden) byId('signInMenu').hidden = true
    trigger.hidden = !signedIn

    if (!signedIn) {
        menu.hidden = true
        trigger.setAttribute('aria-expanded', 'false')
    }

    if (!account) return
    trigger.dataset.tip = account.name || account.email
    trigger.setAttribute('aria-label', t('app.accountFor', { name: account.name || account.email }))
    byId('accountName').textContent = account.name || account.email
    byId('accountEmail').textContent = account.email
    renderAvatar(account)
}

function setAccount(next: Account | null, nextState: AccountState): void {
    if (!next && syncTimer) {
        window.clearTimeout(syncTimer)
        syncTimer = undefined
        pendingLibrary = null
    }
    account = next
    state = nextState
    writeCachedAccount(next)
    renderAccount()
    accountListeners.forEach(listener => listener())
}

export function isSignedIn(): boolean {
    return account !== null
}

/** Lets the library drawer redraw when signing in turns sharing on, or out turns it off. */
export function onAccountChange(listener: () => void): void {
    accountListeners.add(listener)
}

const REFETCH_INTERVAL = 30_000
const KEEPALIVE_LIMIT = 64 * 1024

async function fetchLibrary(): Promise<Library | null> {
    fetchedAt = Date.now()
    const result = await apiRequest<{ library: Library }>('/api/library')
    return result?.library ?? null
}

function libraryBody(library: Library): string {
    return JSON.stringify({ library })
}

async function syncLibrary(library: Library): Promise<void> {
    const result = await apiRequest('/api/library', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: libraryBody(library)
    })

    if (!result) showNotice(t('app.savedLocally'))
}

/**
 * @name flushLibrarySync
 * @description Sends a debounced library sync right away, for a page that is being hidden or
 * closed. Uses a keepalive request so it outlives the page, unless the body is over the
 * browser's keepalive limit, where a normal request is the best that can be done.
 * @example
 * window.addEventListener('pagehide', flushLibrarySync)
 */
export function flushLibrarySync(): void {
    if (!syncTimer || !pendingLibrary) return
    window.clearTimeout(syncTimer)
    syncTimer = undefined
    const library = pendingLibrary
    pendingLibrary = null
    const body = libraryBody(library)
    if (new TextEncoder().encode(body).byteLength > KEEPALIVE_LIMIT) {
        void syncLibrary(library)
        return
    }
    fetch(apiUrl('/api/library'), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
        credentials: 'include'
    }).catch(noop)
}

/**
 * @name refetchLibrary
 * @description Fetches the account's library again when signed in, at most once every 30
 * seconds and never twice at once. Resolves to null when skipped or failed.
 * @example
 * const remote = await refetchLibrary()
 */
export async function refetchLibrary(now = Date.now()): Promise<Library | null> {
    if (!account || fetching || now - fetchedAt < REFETCH_INTERVAL) return null
    fetching = true
    try {
        return await fetchLibrary()
    } catch {
        noop()
        return null
    } finally {
        fetching = false
    }
}

export function beginSignIn(provider: OAuthProvider): void {
    state = 'pending'
    renderAccount()
    track('account.sign-in', { provider })
    window.location.assign(apiUrl(`/api/auth/${provider}`))
}

export async function signOut(): Promise<void> {
    await fetch(apiUrl('/api/auth/logout'), { method: 'POST', credentials: 'include' })
    setAccount(null, 'signed-out')
    track('account.sign-out')
}

export function scheduleLibrarySync(library: Library): void {
    if (!account) return
    if (syncTimer) window.clearTimeout(syncTimer)
    pendingLibrary = library
    syncTimer = window.setTimeout(() => {
        syncTimer = undefined
        pendingLibrary = null
        void syncLibrary(library)
    }, 600)
}

/** Paints the last known account before the network confirms it, so a reload keeps the header steady. */
export function wireAccount(): void {
    account = readCachedAccount()
    state = 'pending'
    renderAccount()
    onLocaleChange(() => {
        renderSignInMenu()
        renderAccount()
    })
}

function knownProviders(value: unknown): Provider[] {
    if (!Array.isArray(value)) return []
    return value.filter(
        (entry): entry is Provider => entry === 'google' || entry === 'github' || entry === 'email'
    )
}

export async function initializeAccount(localLibrary: Library): Promise<Library | null> {
    const [offered, result] = await Promise.all([
        apiRequest<{ providers: unknown }>('/api/auth/providers'),
        apiRequest<{ account: Account }>('/api/auth/me')
    ])
    providers = knownProviders(offered?.providers)
    renderSignInMenu()

    const next = result?.account ?? null
    setAccount(next, next ? 'signed-in' : 'signed-out')
    if (!next) return null

    const remoteLibrary = await fetchLibrary()
    if (!remoteLibrary) return null
    scheduleLibrarySync(localLibrary)
    return remoteLibrary
}
