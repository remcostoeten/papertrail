import { byId } from '@/ui/dom/el'
import type { Library } from '@/core/types'

type Account = {
  email: string
  name: string
  picture?: string
}

const configuredApiOrigin: unknown = import.meta.env.VITE_API_ORIGIN
const apiOrigin = typeof configuredApiOrigin === 'string' ? configuredApiOrigin : ''

let account: Account | null = null
let syncTimer: number | undefined

function apiUrl(path: string): string {
  return `${apiOrigin}${path}`
}

function updateAccountUi(): void {
  const signIn = byId<HTMLButtonElement>('signInBtn')
  const signOut = byId<HTMLButtonElement>('signOutBtn')
  const name = byId('accountName')
  const signedIn = account !== null

  signIn.hidden = signedIn
  signOut.hidden = !signedIn
  name.hidden = !signedIn
  name.textContent = account?.name ?? ''
}

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  const response = await fetch(apiUrl(path), { credentials: 'include', ...init })
  if (!response.ok) return null
  return (await response.json()) as T
}

async function fetchLibrary(): Promise<Library | null> {
  const result = await request<{ library: Library }>('/api/library')
  return result?.library ?? null
}

async function syncLibrary(library: Library): Promise<void> {
  const result = await request('/api/library', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ library }),
  })

  if (!result) byId('saveState').textContent = 'Saved locally'
}

export function beginSignIn(): void {
  window.location.assign(apiUrl('/api/auth/google'))
}

export async function signOut(): Promise<void> {
  await fetch(apiUrl('/api/auth/logout'), { method: 'POST', credentials: 'include' })
  account = null
  updateAccountUi()
}

export function scheduleLibrarySync(library: Library): void {
  if (!account) return
  if (syncTimer) window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    void syncLibrary(library)
  }, 600)
}

export function wireAccount(): void {
  updateAccountUi()
}

export async function initializeAccount(localLibrary: Library): Promise<Library | null> {
  const result = await request<{ account: Account }>('/api/auth/me')
  account = result?.account ?? null
  updateAccountUi()
  if (!account) return null

  const remoteLibrary = await fetchLibrary()
  if (!remoteLibrary) return null
  scheduleLibrarySync(localLibrary)
  return remoteLibrary
}
