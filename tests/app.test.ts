// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bootApp } from './helpers/app'

async function boot() {
  return bootApp(async ({ app }) => {
    const drawer = await import('@/ui/drawer/render-drawer-state')
    const chrome = await import('@/app/chrome')
    const inlineEdit = await import('@/ui/preview/inline-edit')
    const tailor = await import('@/ui/tailor/render-tailor')
    const history = await import('@/core/history')

    chrome.wireChrome()
    drawer.wireDrawerControls()
    inlineEdit.wireInlineEdit()
    history.primeHistory(app.getState())

    return { drawer, chrome, history, inlineEdit, tailor }
  })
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

describe('resume compatibility', () => {
  it('describes its limits and reads back the exported PDF on demand', async () => {
    const { tailor } = await boot()
    tailor.openTailorDrawer()

    expect(document.querySelector('.tailor-structure > label')?.textContent).toBe('Compatibility')
    expect(document.querySelector('.tailor-structure .tailor-section-note')?.textContent).toContain(
      'cannot predict a hiring decision',
    )
    expect(document.querySelector('.tailor-parsed summary')?.textContent).toBe('PDF text read-back')
    expect(document.querySelector('.tailor-parsed pre')?.textContent).toContain('Open this section')
  })

  it('quotes a wording problem and takes it to the section it came from', async () => {
    const { app, tailor } = await boot()
    HTMLElement.prototype.scrollIntoView = vi.fn()
    const section = app.getState().sections.find(candidate => candidate.type === 'experience')
    const entry = section && 'entries' in section ? section.entries[0] : undefined
    if (!section || !entry) throw new Error('no experience entry')
    entry.desc = '<ul><li>Shipped the the billing rewrite</li></ul>'
    tailor.openTailorDrawer()

    const finding = document.querySelector('.tailor-proofread .tailor-finding')
    expect(finding?.querySelector('.tailor-quote')?.textContent).toContain('the the')

    finding?.querySelector<HTMLButtonElement>('.tailor-finding-action')?.click()
    expect(document.getElementById('tailorDrawer')?.classList.contains('open')).toBe(false)
    expect(document.querySelector(`[data-nav-id="${section.id}"]`)).toBeTruthy()
  })

  it('takes a finding to the relevant editor card', async () => {
    const { app, tailor } = await boot()
    HTMLElement.prototype.scrollIntoView = vi.fn()
    app.getState().personal.name = ''
    tailor.openTailorDrawer()

    const action = [...document.querySelectorAll<HTMLButtonElement>('.tailor-finding-action')].find(
      button => button.textContent === 'Edit details',
    )
    action?.click()

    expect(document.getElementById('tailorDrawer')?.classList.contains('open')).toBe(false)
    expect(document.activeElement).toBe(
      document.querySelector('[data-nav-id="personal"] input, [data-nav-id="personal"] textarea'),
    )
  })
})

describe('application details', () => {
  it('updates the stage and records the application date', async () => {
    const { app, tailor } = await boot()
    app.draft().application = {
      company: 'Acme',
      role: 'Senior Frontend Engineer',
      url: '',
      stage: 'preparing',
      appliedAt: '',
      notes: '',
    }
    tailor.openTailorDrawer()

    const stage = document.querySelector<HTMLSelectElement>('[aria-label="Application stage"]')
    if (!stage) throw new Error('missing application stage')
    stage.value = 'applied'
    stage.dispatchEvent(new Event('change'))

    expect(app.draft().application?.stage).toBe('applied')
    expect(app.draft().application?.appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(document.querySelector<HTMLInputElement>('[aria-label="Applied date"]')?.value).toBe(
      app.draft().application?.appliedAt,
    )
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

  it('toggles page flow per section and marks the break on the sheet', async () => {
    const { app } = await boot()
    const target = app.getState().sections[1]
    const groups = document.querySelectorAll<HTMLElement>('[aria-label="Page flow"]')
    const group = groups[1]
    const [breakBtn, keepBtn] = [...(group?.querySelectorAll('button') ?? [])]

    expect(breakBtn?.textContent).toBe('Start on a new page')
    expect(keepBtn?.textContent).toBe('Keep entries whole')
    expect(document.querySelector('#sheet .r-break-marker')).toBeNull()

    breakBtn?.click()
    expect(target?.pageBreak).toBe(true)
    expect(
      document.querySelector('#sheet .r-section.r-break-before .r-break-marker'),
    ).not.toBeNull()

    const keep = document.querySelectorAll<HTMLElement>('[aria-label="Page flow"]')[1]
    keep?.querySelectorAll('button')[1]?.click()
    expect(target?.keepTogether).toBe(true)
    expect(document.querySelector('#sheet .r-section.r-keep')).not.toBeNull()

    const again = document.querySelectorAll<HTMLElement>('[aria-label="Page flow"]')[1]
    again?.querySelectorAll('button')[0]?.click()
    expect(target?.pageBreak).toBeUndefined()
    expect(document.querySelector('#sheet .r-break-marker')).toBeNull()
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

  it('undoes an active inline edit with Ctrl+Z', async () => {
    const { app } = await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    if (!name) throw new Error('missing name on the sheet')
    const previous = app.getState().personal.name

    name.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    name.textContent = 'Nina Kowalski'
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }))

    expect(app.getState().personal.name).toBe(previous)
    expect(document.querySelector('.r-name')?.textContent).toBe(previous)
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

describe('inline editing on the preview', () => {
  /** Double-clicks a node, retypes it, and commits the way a blur would. */
  function retype(node: HTMLElement, text: string): void {
    node.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    node.textContent = text
    node.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  }

  function press(node: HTMLElement, key: string, shiftKey = false): void {
    node.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }))
  }

  it('marks the values on the sheet as editable', async () => {
    await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    expect(name?.classList.contains('r-edit')).toBe(true)
    expect(name?.getAttribute('title')).toBe('Double-click, press Enter, or type to edit your name')
  })

  it('opens a value for editing on double-click only', async () => {
    await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    expect(name?.getAttribute('contenteditable')).toBeNull()

    name?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    expect(name?.getAttribute('contenteditable')).toBe('true')
    expect(name?.classList.contains('is-editing')).toBe(true)
  })

  it('opens a focused value for editing with Enter or typing', async () => {
    await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    const title = document.querySelector<HTMLElement>('.r-title')
    if (!name || !title) throw new Error('missing personal fields on the sheet')

    expect(name.tabIndex).toBe(0)
    name.focus()
    press(name, 'Enter')
    expect(name.getAttribute('contenteditable')).toBe('true')

    press(name, 'Escape')
    title.focus()
    press(title, 'D')
    expect(title.getAttribute('contenteditable')).toBe('true')
    expect(title.textContent).toBe('D')
  })

  it('writes the typed name back into the resume and the editor panel', async () => {
    const { app } = await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    if (name) retype(name, 'Nina Kowalski')

    expect(app.getState().personal.name).toBe('Nina Kowalski')
    expect(name?.getAttribute('contenteditable')).toBeNull()
    const field = document.querySelector<HTMLInputElement>('#editor input')
    expect(field?.value).toBe('Nina Kowalski')
  })

  it('edits an entry role, a date and a section title in place', async () => {
    const { app } = await boot()
    const sheet = document.getElementById('sheet')

    const role = sheet?.querySelector<HTMLElement>('.r-entry strong')
    if (role) retype(role, 'Staff Engineer')

    const start = sheet?.querySelector<HTMLElement>('.r-dates span')
    if (start) retype(start, '2021')

    const experience = app.getState().sections[1]
    expect(experience && 'entries' in experience && experience.entries[0]).toMatchObject({
      role: 'Staff Engineer',
      start: '2021',
    })

    const heading = sheet?.querySelector<HTMLElement>('.r-section h3')
    if (heading) retype(heading, 'Profile & goals')
    expect(app.getState().sections[0]?.title).toBe('Profile & goals')
  })

  it('replaces a single skill without disturbing the rest of the list', async () => {
    const { app } = await boot()
    const skill = document.querySelectorAll<HTMLElement>('.r-skills li')[1]
    if (skill) retype(skill, 'Preact')

    const skills = app.getState().sections.find(sec => sec.type === 'skills')
    expect(skills && 'skills' in skills && skills.skills).toBe(
      'TypeScript, Preact, Node.js, CSS, Accessibility, Testing, CI/CD',
    )
  })

  it('drops a list item that is emptied out', async () => {
    const { app } = await boot()
    const skill = document.querySelectorAll<HTMLElement>('.r-skills li')[0]
    if (skill) retype(skill, '  ')

    const skills = app.getState().sections.find(sec => sec.type === 'skills')
    expect(skills && 'skills' in skills && skills.skills).toBe(
      'React, Node.js, CSS, Accessibility, Testing, CI/CD',
    )
  })

  it('commits on Enter and abandons the edit on Escape', async () => {
    const { app } = await boot()
    const before = app.getState().personal.title

    const title = document.querySelector<HTMLElement>('.r-title')
    title?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    if (title) title.textContent = 'Design Engineer'
    if (title) press(title, 'Enter')
    expect(app.getState().personal.title).toBe('Design Engineer')

    const name = document.querySelector<HTMLElement>('.r-name')
    name?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    if (name) name.textContent = 'Discarded'
    if (name) press(name, 'Escape')
    expect(app.getState().personal.name).not.toBe('Discarded')
    expect(name?.getAttribute('contenteditable')).toBeNull()

    expect(before).not.toBe('Design Engineer')
  })

  it('moves an inline edit between preview fields with Tab and Shift+Tab', async () => {
    const { app } = await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    const title = document.querySelector<HTMLElement>('.r-title')
    if (!name || !title) throw new Error('missing personal fields on the sheet')

    name.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    name.textContent = 'Nina Kowalski'
    press(name, 'Tab')

    expect(app.getState().personal.name).toBe('Nina Kowalski')
    expect(name.getAttribute('contenteditable')).toBeNull()
    expect(title.getAttribute('contenteditable')).toBe('true')
    expect(document.activeElement).toBe(title)

    press(title, 'Tab', true)

    expect(title.getAttribute('contenteditable')).toBeNull()
    expect(name.getAttribute('contenteditable')).toBe('true')
    expect(document.activeElement).toBe(name)
  })

  it('floats a format bar over a selection in a rich value and keeps the edit open while it is used', async () => {
    const { app } = await boot()
    const summary = document.querySelector<HTMLElement>('.r-summary')
    if (!summary) throw new Error('no summary on the sheet')

    summary.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    const bar = document.querySelector<HTMLElement>('.format-bar')
    expect(bar?.hidden).toBe(true)

    Range.prototype.getBoundingClientRect = () => new DOMRect(100, 200, 80, 16)
    const range = document.createRange()
    range.selectNodeContents(summary)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
    expect(bar?.hidden).toBe(false)

    const bold = bar?.querySelector<HTMLButtonElement>('[aria-label^="Bold"]')
    const exec = vi.fn(() => {
      summary.innerHTML = `<b>${summary.innerHTML}</b>`
      return true
    })
    document.execCommand = exec
    bold?.click()
    expect(exec).toHaveBeenCalledWith('bold', false, undefined)

    const link = bar?.querySelector<HTMLButtonElement>('[aria-label^="Link selected"]')
    window.getSelection()?.removeAllRanges()
    document.dispatchEvent(new Event('selectionchange'))
    link?.click()
    const linkInput = bar?.querySelector<HTMLInputElement>('[aria-label="Link URL"]')
    expect(linkInput?.parentElement?.style.display).toBe('flex')
    if (linkInput) linkInput.value = 'example.com'
    bar?.querySelector<HTMLButtonElement>('.link-row .btn:not(.ghost)')?.click()
    expect(exec).toHaveBeenLastCalledWith('createLink', false, 'https://example.com')

    summary.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: bold }))
    expect(summary.getAttribute('contenteditable')).toBe('true')

    summary.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    expect(summary.getAttribute('contenteditable')).toBeNull()
    expect(bar?.hidden).toBe(true)
    const section = app.getState().sections[0]
    expect(section && 'text' in section && section.text).toMatch(/^<b>.*<\/b>$/)
  })

  it('keeps the link row visible while the URL field holds the selection', async () => {
    await boot()
    const summary = document.querySelector<HTMLElement>('.r-summary')
    if (!summary) throw new Error('no summary on the sheet')

    summary.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    const bar = document.querySelector<HTMLElement>('.format-bar')
    Range.prototype.getBoundingClientRect = () => new DOMRect(100, 200, 80, 16)
    const range = document.createRange()
    range.selectNodeContents(summary)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))

    bar?.querySelector<HTMLButtonElement>('[aria-label^="Link selected"]')?.click()
    const linkInput = bar?.querySelector<HTMLInputElement>('[aria-label="Link URL"]')
    expect(linkInput?.parentElement?.style.display).toBe('flex')

    window.getSelection()?.removeAllRanges()
    document.dispatchEvent(new Event('selectionchange'))
    expect(bar?.hidden).toBe(false)

    const exec = vi.fn(() => true)
    document.execCommand = exec
    if (linkInput) linkInput.value = 'https://example.com/cv'
    linkInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(exec).toHaveBeenLastCalledWith('createLink', false, 'https://example.com/cv')
    expect(linkInput?.parentElement?.style.display).toBe('none')

    summary.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })

  it('links a bare caret by writing the URL as its own text', async () => {
    await boot()
    const summary = document.querySelector<HTMLElement>('.r-summary')
    if (!summary) throw new Error('no summary on the sheet')

    summary.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    const bar = document.querySelector<HTMLElement>('.format-bar')
    Range.prototype.getBoundingClientRect = () => new DOMRect(100, 200, 80, 16)
    const caret = document.createRange()
    caret.selectNodeContents(summary)
    caret.collapse(false)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(caret)
    document.dispatchEvent(new Event('selectionchange'))

    summary.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
    const linkInput = bar?.querySelector<HTMLInputElement>('[aria-label="Link URL"]')
    expect(linkInput?.parentElement?.style.display).toBe('flex')

    const exec = vi.fn(() => true)
    document.execCommand = exec
    if (linkInput) linkInput.value = 'example.com'
    bar?.querySelector<HTMLButtonElement>('.link-row .btn:not(.ghost)')?.click()
    expect(exec).toHaveBeenLastCalledWith('createLink', false, 'https://example.com')
    expect(summary.textContent).toContain('https://example.com')

    summary.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })

  it('offers the format bar on a one-line field and stores its inline markup', async () => {
    const { app } = await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    if (!name) throw new Error('no name on the sheet')

    name.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    const bar = document.querySelector<HTMLElement>('.format-bar')
    Range.prototype.getBoundingClientRect = () => new DOMRect(100, 200, 80, 16)
    const range = document.createRange()
    range.selectNodeContents(name)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
    expect(bar?.hidden).toBe(false)

    name.innerHTML = 'Nina <b>Kowalski</b><div>Jr.</div>'
    name.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    expect(app.getState().personal.name).toBe('Nina <b>Kowalski</b> Jr.')
    expect(name.getAttribute('contenteditable')).toBeNull()
    expect(bar?.hidden).toBe(true)
    expect(document.querySelector<HTMLElement>('.r-name')?.querySelector('b')?.textContent).toBe(
      'Kowalski',
    )

    const again = document.querySelector<HTMLElement>('.r-name')
    if (again) retype(again, 'Nina Kowalski')
    expect(app.getState().personal.name).toBe('Nina Kowalski')
  })

  it('records an inline edit in the undo history', async () => {
    const { app, history } = await boot()
    const name = document.querySelector<HTMLElement>('.r-name')
    if (name) retype(name, 'Nina Kowalski')

    const undone = history.undo()
    expect(undone?.personal.name).not.toBe('Nina Kowalski')
    if (undone) app.replaceState(undone)
    expect(app.getState().personal.name).not.toBe('Nina Kowalski')
  })
})

describe('mobile chrome metrics', () => {
  it('publishes the measured app bar and view tab heights', async () => {
    await boot()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        disconnect(): void {}
      },
    )
    const { wireMetrics } = await import('@/app/metrics')
    wireMetrics()

    const root = document.documentElement
    expect(root.style.getPropertyValue('--appbar-h')).toMatch(/^\d+px$/)
    expect(root.style.getPropertyValue('--tabs-h')).toMatch(/^\d+px$/)
    vi.unstubAllGlobals()
  })
})
