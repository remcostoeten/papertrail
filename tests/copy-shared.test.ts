// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COPY_PARAM, PENDING_COPY_KEY } from '@/core/constants'
import { blankResume } from '@/core/state'

let signedIn = false

vi.mock('@/storage/account-sync', () => ({
  isSignedIn: () => signedIn,
  scheduleLibrarySync: () => undefined,
}))

function mountDocument(): void {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? ''
  document.body.innerHTML = body
}

async function boot() {
  vi.resetModules()
  mountDocument()
  const refresh = await import('@/app/refresh')
  const render = await import('@/app/render')
  const app = await import('@/app/store')
  const copy = await import('@/app/copy-shared')
  refresh.setRefreshers({
    all: render.renderAll,
    preview: render.renderPreviewOnly,
    editor: render.renderEditorOnly,
  })
  render.renderAll()
  return { app, copy }
}

function stubSharedFetch(name: string): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : input.toString()
      if (!url.includes('/api/shared/tok123'))
        return Promise.resolve(new Response(null, { status: 404 }))
      const data = blankResume()
      data.personal.name = 'Shared Person'
      return Promise.resolve(Response.json({ name, updated: 1, data }))
    }),
  )
}

beforeEach(() => {
  localStorage.clear()
  signedIn = false
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('copying a shared resume', () => {
  it('moves the ?copy token off the URL and into storage', async () => {
    window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123&other=1`)
    const { copy } = await boot()
    copy.claimCopyRequest()
    expect(window.location.search).toBe('?other=1')
    const pending = JSON.parse(localStorage.getItem(PENDING_COPY_KEY) ?? '{}') as { token?: string }
    expect(pending.token).toBe('tok123')
  })

  it('adds the shared resume to a signed-in library and switches to it', async () => {
    signedIn = true
    stubSharedFetch('Jane — Acme')
    window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123`)
    const { app, copy } = await boot()
    const before = app.library.drafts.length
    copy.claimCopyRequest()
    await copy.settleCopyRequest()

    expect(app.library.drafts.length).toBe(before + 1)
    expect(app.draft().name).toBe('Jane — Acme')
    expect(app.getState().personal.name).toBe('Shared Person')
    expect(localStorage.getItem(PENDING_COPY_KEY)).toBeNull()
    expect(document.getElementById('saveState')?.textContent).toContain('Copied')
  })

  it('keeps the request and asks for a sign-in when signed out', async () => {
    stubSharedFetch('Jane — Acme')
    window.history.replaceState(null, '', `/?${COPY_PARAM}=tok123`)
    const { app, copy } = await boot()
    const signIn = document.getElementById('signInBtn') as HTMLButtonElement
    signIn.hidden = false
    const before = app.library.drafts.length
    copy.claimCopyRequest()
    await copy.settleCopyRequest()

    expect(app.library.drafts.length).toBe(before)
    expect(localStorage.getItem(PENDING_COPY_KEY)).not.toBeNull()
    expect(document.getElementById('saveState')?.textContent).toContain('Sign in')
  })

  it('drops a request that sat around for over an hour', async () => {
    signedIn = true
    stubSharedFetch('Jane — Acme')
    localStorage.setItem(
      PENDING_COPY_KEY,
      JSON.stringify({ token: 'tok123', at: Date.now() - 2 * 60 * 60 * 1000 }),
    )
    const { app, copy } = await boot()
    const before = app.library.drafts.length
    await copy.settleCopyRequest()
    expect(app.library.drafts.length).toBe(before)
    expect(localStorage.getItem(PENDING_COPY_KEY)).toBeNull()
  })
})
