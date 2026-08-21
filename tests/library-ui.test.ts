// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bootLibraryApp } from './helpers/app'

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing #${id}`)
  return node as T
}

beforeEach(() => {
  localStorage.clear()
})

describe('the app bar new menu', () => {
  it('opens the saved drafts from the current draft title', async () => {
    await bootLibraryApp()

    byId('draftSwitcherBtn').click()

    expect(byId('libraryDrawer').classList.contains('open')).toBe(true)
    expect(document.querySelectorAll('#libList .draft-card')).toHaveLength(1)
    expect(byId('libList').textContent).toContain(byId('draftNameLabel').textContent)
  })

  it('moves focus into the draft library and keeps Tab within it', async () => {
    await bootLibraryApp()

    byId('draftSwitcherBtn').click()
    await Promise.resolve()

    const library = byId('libraryDrawer')
    const first = byId<HTMLButtonElement>('exampleBtn')
    const last = [
      ...library.querySelectorAll<HTMLElement>(
        '[tabindex], button, input, select, textarea, a[href]',
      ),
    ]
      .filter(element => !element.closest('[hidden]') && !element.matches('input[type="hidden"]'))
      .at(-1)
    expect(document.activeElement).toBe(first)
    expect(last).toBeTruthy()

    last?.focus()
    last?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))

    expect(document.activeElement).toBe(first)
  })

  it('opens drafts with the import panel showing', async () => {
    await bootLibraryApp()
    byId('menuPasteImportBtn').click()
    expect(byId('libraryDrawer').classList.contains('open')).toBe(true)
    expect(byId('importPanel').hidden).toBe(false)
  })

  it('reports a bad PDF in the panel', async () => {
    await bootLibraryApp()
    byId('menuPasteImportBtn').click()

    const input = byId<HTMLInputElement>('pdfInput')
    const file = new File([new Uint8Array([1, 2, 3])], 'x.pdf', { type: 'application/pdf' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    input.dispatchEvent(new Event('change'))

    await vi.waitFor(() => expect(byId('importError').textContent).not.toBe(''), { timeout: 4000 })
    expect(byId('importError').textContent).toMatch(/no readable pages/)
    expect(byId<HTMLButtonElement>('pdfImportBtn').disabled).toBe(false)
  })
})

describe('history and recovery', () => {
  it('keeps automatic checkpoints after a reload and restores one', async () => {
    let harness = await bootLibraryApp()
    const original = harness.app.getState().personal.name
    harness.app.getState().personal.name = 'Edited name'
    harness.app.persist()

    harness = await bootLibraryApp()
    byId('libraryBtn').click()
    byId('recoveryToggle').click()

    expect(byId('recoveryBody').textContent).toContain('Automatic checkpoint')
    const restore = [...byId('recoveryBody').querySelectorAll<HTMLButtonElement>('button')].find(
      button => button.textContent === 'Restore',
    )
    restore?.click()
    expect(harness.app.getState().personal.name).toBe(original)
  })

  it('recovers a deleted draft with its contents', async () => {
    const { app } = await bootLibraryApp()
    const source = app.library.drafts[0]
    if (!source) throw new Error('missing initial draft')
    const removed = structuredClone(source)
    removed.id = 'removed'
    removed.name = 'Recover me'
    app.library.drafts.push(removed)
    app.deleteDraft(removed.id)
    app.persist()

    byId('libraryBtn').click()
    byId('recoveryToggle').click()
    expect(byId('recoveryBody').textContent).toContain('Recover me')

    const recover = [...byId('recoveryBody').querySelectorAll<HTMLButtonElement>('button')].find(
      button => button.textContent === 'Recover',
    )
    recover?.click()
    expect(app.library.drafts.some(draft => draft.id === removed.id)).toBe(true)
    expect(app.library.deleted).toEqual([])
  })
})

describe('application tracking', () => {
  it('shows application metadata and filters drafts by stage', async () => {
    const { app } = await bootLibraryApp()
    app.draft().application = {
      company: 'Acme',
      role: 'Senior Frontend Engineer',
      url: 'https://example.com/job',
      stage: 'interview',
      appliedAt: '2026-08-20',
      notes: 'Meet the team.',
    }

    byId('libraryBtn').click()

    expect(byId('libList').textContent).toContain('Interview')
    expect(byId('libList').textContent).toContain('Acme · Senior Frontend Engineer')

    const stage = byId<HTMLSelectElement>('libStage')
    stage.value = 'rejected'
    stage.dispatchEvent(new Event('change'))

    expect(document.querySelectorAll('#libList .draft-card')).toHaveLength(0)
    expect(byId('libList').textContent).toContain('No drafts at this application stage.')

    stage.value = 'interview'
    stage.dispatchEvent(new Event('change'))

    expect(document.querySelectorAll('#libList .draft-card')).toHaveLength(1)
  })
})
