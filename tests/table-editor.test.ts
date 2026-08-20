// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MatrixSection, Resume } from '@/core/types'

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
  const chrome = await import('@/app/chrome')
  const history = await import('@/core/history')

  refresh.setRefreshers({
    all: render.renderAll,
    preview: render.renderPreviewOnly,
    editor: render.renderEditorOnly,
  })
  chrome.wireChrome()
  render.renderAll()
  history.primeHistory(app.getState())

  return app
}

function click(label: string, scope: ParentNode = document): void {
  const button = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    b => b.textContent === label,
  )
  if (!button) throw new Error(`no button labelled ${label}`)
  button.click()
}

/** The card of the one matrix section, which the tests add before each assertion. */
function card(state: Resume): HTMLElement {
  const section = state.sections.find(s => s.type === 'matrix')
  const node = document.querySelector<HTMLElement>(`[data-nav-id="${section?.id}"]`)
  if (!node) throw new Error('no matrix card')
  return node
}

function matrix(state: Resume): MatrixSection {
  const section = state.sections.find(s => s.type === 'matrix')
  if (!section || section.type !== 'matrix') throw new Error('no matrix section')
  return section
}

/** Every row carries exactly one cell per column, or two when the section is a list. */
function invariantWidth(sec: MatrixSection): number {
  return sec.columns.length || 2
}

function expectInvariant(sec: MatrixSection): void {
  const width = invariantWidth(sec)
  sec.rows.forEach(row => expect(row.cells).toHaveLength(width))
}

beforeEach(() => {
  localStorage.clear()
})

describe('the table preset', () => {
  it('adds a section with three named columns and one empty row', async () => {
    const app = await boot()
    click('+ Table')

    const sec = matrix(app.getState())
    expect(sec.columns.map(c => c.label)).toEqual(['Skill', 'Level', 'Years'])
    expect(sec.rows).toHaveLength(1)
    expectInvariant(sec)
  })

  it('reaches the preview as a headed table', async () => {
    const app = await boot()
    click('+ Table')
    const sec = matrix(app.getState())
    sec.rows[0] = { id: 'r1', cells: ['SAP IBP', 'Senior', '6+ years'] }
    const render = await import('@/app/render')
    render.renderAll()

    const grid = document.querySelector('#sheet .r-matrix')
    expect(grid?.getAttribute('data-mode')).toBe('table')
    expect([...grid!.querySelectorAll('.r-matrix-head')].map(n => n.textContent)).toEqual([
      'Skill',
      'Level',
      'Years',
    ])
    expect(document.getElementById('sheet')?.textContent).toContain('6+ years')
  })
})

describe('the column manager', () => {
  it('keeps every row one cell per column when a column is added', async () => {
    const app = await boot()
    click('+ Table')
    const sec = matrix(app.getState())
    sec.rows[0] = { id: 'r1', cells: ['SAP IBP', 'Senior', '6+ years'] }

    click('+ Add column', card(app.getState()))

    expect(sec.columns).toHaveLength(4)
    expectInvariant(sec)
    expect(sec.rows[0]?.cells).toEqual(['SAP IBP', 'Senior', '6+ years', ''])
  })

  it('takes the matching cell out of every row when a column is removed', async () => {
    const app = await boot()
    click('+ Table')
    const sec = matrix(app.getState())
    sec.rows[0] = { id: 'r1', cells: ['SAP IBP', 'Senior', '6+ years'] }

    const remove = card(app.getState()).querySelector<HTMLButtonElement>(
      '[aria-label="Delete column 2"]',
    )
    remove?.click()

    expect(sec.columns.map(c => c.label)).toEqual(['Skill', 'Years'])
    expect(sec.rows[0]?.cells).toEqual(['SAP IBP', '6+ years'])
    expectInvariant(sec)
  })

  it('falls back to the labelled list when the last column goes, without losing text', async () => {
    const app = await boot()
    click('+ Table')
    const sec = matrix(app.getState())
    sec.rows[0] = { id: 'r1', cells: ['SAP IBP', 'Senior', '6+ years'] }

    for (let i = 0; i < 3; i += 1) {
      const node = card(app.getState()).querySelector<HTMLButtonElement>(
        '[aria-label="Delete column 1"]',
      )
      node?.click()
    }

    expect(sec.columns).toEqual([])
    expectInvariant(sec)
    expect(sec.rows[0]?.cells[0]).toBe('6+ years')
    expect(document.querySelector('#sheet .r-matrix')?.getAttribute('data-mode')).toBeNull()
  })

  it('seeds two blank columns from the list without disturbing the rows', async () => {
    const app = await boot()
    click('+ Skill matrix')
    const sec = matrix(app.getState())
    sec.rows.push({ id: 'r1', cells: ['Frontend', 'React, CSS'] })
    const render = await import('@/app/render')
    render.renderAll()

    click('+ Add columns', card(app.getState()))

    expect(sec.columns).toHaveLength(2)
    expect(sec.columns.every(c => c.label === '')).toBe(true)
    expect(sec.rows[0]?.cells).toEqual(['Frontend', 'React, CSS'])
    expect(document.querySelector('#sheet .r-matrix')?.getAttribute('data-mode')).toBe('table')
  })
})

describe('the row-kind toggle', () => {
  it('turns a row into a subheading and back without dropping its text', async () => {
    const app = await boot()
    click('+ Table')
    const sec = matrix(app.getState())
    sec.rows[0] = { id: 'r1', cells: ['Focus', 'Senior', '6+ years'] }
    const render = await import('@/app/render')
    render.renderAll()

    const seg = card(app.getState()).querySelector<HTMLElement>('[aria-label="Row type"]')
    click('Subheading', seg!)
    expect(matrix(app.getState()).rows[0]?.kind).toBe('subhead')
    expect(document.querySelector('#sheet .r-matrix-subhead')?.textContent).toBe('Focus')

    const again = card(app.getState()).querySelector<HTMLElement>('[aria-label="Row type"]')
    click('Row', again!)
    const back = matrix(app.getState())
    expect(back.rows[0]?.kind).toBe('row')
    expect(back.rows[0]?.cells[0]).toBe('Focus')
    expectInvariant(back)
  })
})
