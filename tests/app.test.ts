// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Boots the real UI against the real index.html body, so a broken selector or a
 * render-time exception fails here rather than in the browser.
 */
function mountDocument(): void {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? ''
  document.body.innerHTML = body
}

/** Fresh module graph plus the real markup, so each test starts from a clean boot. */
async function boot() {
  vi.resetModules()
  mountDocument()

  const refresh = await import('@/app/refresh')
  const render = await import('@/app/render')
  const app = await import('@/app/store')
  const drawer = await import('@/ui/drawer/render-drawer-state')
  const chrome = await import('@/app/chrome')
  const history = await import('@/core/history')

  refresh.setRefreshers({ all: render.renderAll, preview: render.renderPreviewOnly })
  chrome.wireChrome()
  drawer.wireDrawerControls()
  render.renderAll()
  history.primeHistory(app.getState())

  return { app, render, drawer, chrome, refresh, history }
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the editor boots', () => {
  it('renders the personal card, one card per section, and the add-section card', async () => {
    const { app } = await boot()
    const cards = document.querySelectorAll('#editor .card')
    expect(cards.length).toBe(app.getState().sections.length + 2)
    expect(document.querySelector('#editor .card-title-static')?.textContent).toBe(
      'Personal details',
    )
  })

  it('renders the preview sheet with the resume content', async () => {
    const { app } = await boot()
    const sheet = document.getElementById('sheet')
    expect(sheet?.querySelector('.r-name')?.textContent).toBe(app.getState().personal.name)
    expect(sheet?.querySelectorAll('.r-section').length).toBeGreaterThan(0)
  })

  it('offers every section preset as an add button', async () => {
    await boot()
    const { SECTION_PRESETS } = await import('@/ui/editor/presets')
    const cards = document.querySelectorAll('#editor .card')
    const addCard = cards[cards.length - 1]
    expect(addCard?.querySelector('.card-title-static')?.textContent).toBe('Add a section')
    expect(addCard?.querySelectorAll('.add-section-row button').length).toBe(SECTION_PRESETS.length)
  })
})

describe('editing', () => {
  it('adds a section and shows it in the preview', async () => {
    const { app } = await boot()
    const before = app.getState().sections.length

    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.add-section-row button')]
    const projects = buttons.find(b => b.textContent === '+ Projects')
    projects?.click()

    expect(app.getState().sections.length).toBe(before + 1)
    expect(app.getState().sections.at(-1)?.title).toBe('Projects')
    expect(document.getElementById('sheet')?.textContent).toContain('Projects')
  })

  it('hides a section from the sheet without deleting it', async () => {
    const { app } = await boot()
    const target = app.getState().sections[1]
    const hide = document.querySelectorAll<HTMLButtonElement>('[aria-label="Hide from resume"]')[1]
    hide?.click()

    expect(target?.visible).toBe(false)
    expect(app.getState().sections.length).toBeGreaterThan(1)
  })

  it('duplicates a section with fresh ids', async () => {
    const { app } = await boot()
    const original = app.getState().sections[1]
    const copy = document.querySelectorAll<HTMLButtonElement>('[aria-label="Duplicate section"]')[1]
    copy?.click()

    const made = app.getState().sections[2]
    expect(made?.title).toBe(`${original?.title} copy`)
    expect(made?.id).not.toBe(original?.id)
  })
})

describe('undo and redo', () => {
  it('steps back to the state before an edit', async () => {
    const { app, history, render } = await boot()
    const before = app.getState().sections.length

    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.add-section-row button')]
    buttons.find(b => b.textContent === '+ Awards')?.click()
    expect(app.getState().sections.length).toBe(before + 1)

    const undone = history.undo()
    expect(undone).not.toBeNull()
    if (undone) app.replaceState(undone)
    render.renderAll()
    expect(app.getState().sections.length).toBe(before)

    const redone = history.redo()
    if (redone) app.replaceState(redone)
    expect(app.getState().sections.length).toBe(before + 1)
  })

  it('keeps the undo button disabled until something changes', async () => {
    await boot()
    expect(document.querySelector<HTMLButtonElement>('#undoBtn')?.disabled).toBe(true)

    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.add-section-row button')]
    buttons.find(b => b.textContent === '+ Awards')?.click()
    expect(document.querySelector<HTMLButtonElement>('#undoBtn')?.disabled).toBe(false)
  })
})

describe('appearance controls', () => {
  it('switches template, page size and margins through the drawer', async () => {
    const { app } = await boot()

    const letter = document.querySelectorAll<HTMLButtonElement>('#pageSeg button')[1]
    letter?.click()
    expect(app.getState().settings.pageSize).toBe('letter')

    const narrow = document.querySelectorAll<HTMLButtonElement>('#marginSeg button')[0]
    narrow?.click()
    expect(app.getState().settings.margin).toBe('narrow')

    const pressed = document.querySelector('#pageSeg button[aria-pressed="true"]')
    expect(pressed?.textContent).toBe('US Letter')
  })

  it('records the document language for the PDF', async () => {
    const { app } = await boot()
    const input = document.getElementById('langInput') as HTMLInputElement
    input.value = 'nl'
    input.dispatchEvent(new Event('input'))
    expect(app.getState().settings.lang).toBe('nl')
    expect(document.getElementById('sheet')?.getAttribute('lang')).toBe('nl')
  })
})
