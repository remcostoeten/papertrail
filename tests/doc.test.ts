import { describe, expect, it } from 'vitest'
import { ensure, fillRect, newDoc } from '@/pdf/doc'
import type { Column } from '@/pdf/doc'
import { CONTENT_W, PAGE, TOP_Y } from '@/pdf/page'

function column(): Column {
  return { page: 0, x: PAGE.ml, y: TOP_Y, w: CONTENT_W }
}

describe('page geometry', () => {
  it('is A4 in PostScript points', () => {
    expect(PAGE.w).toBeCloseTo(595.28, 2)
    expect(PAGE.h).toBeCloseTo(841.89, 2)
  })

  it('derives the content box from the margins', () => {
    expect(TOP_Y).toBeCloseTo(PAGE.h - PAGE.mt, 5)
    expect(CONTENT_W).toBeCloseTo(PAGE.w - PAGE.ml - PAGE.mr, 5)
  })
})

describe('newDoc', () => {
  it('starts with exactly one empty page', () => {
    const doc = newDoc()
    expect(doc.pages).toHaveLength(1)
    expect(doc.pages[0]).toEqual({ ops: [], bg: [], links: [] })
  })

  it('grows on demand and keeps intermediate pages', () => {
    const doc = newDoc()
    doc.page(3)
    expect(doc.pages).toHaveLength(4)
  })

  it('returns the same object for repeat access', () => {
    const doc = newDoc()
    doc.page(1).ops.push('marker')
    expect(doc.page(1).ops).toEqual(['marker'])
    expect(doc.pages).toHaveLength(2)
  })
})

describe('ensure', () => {
  it('stays on the page when the block fits', () => {
    const doc = newDoc()
    const col = column()
    expect(ensure(doc, col, 100)).toBe(false)
    expect(col.page).toBe(0)
    expect(col.y).toBe(TOP_Y)
    expect(doc.pages).toHaveLength(1)
  })

  it('breaks to a fresh page and resets the cursor when it does not fit', () => {
    const doc = newDoc()
    const col = column()
    col.y = PAGE.mb + 10
    expect(ensure(doc, col, 50)).toBe(true)
    expect(col.page).toBe(1)
    expect(col.y).toBe(TOP_Y)
    expect(doc.pages).toHaveLength(2)
  })

  it('treats landing exactly on the bottom margin as fitting', () => {
    const doc = newDoc()
    const col = column()
    col.y = PAGE.mb + 50
    expect(ensure(doc, col, 50)).toBe(false)
    expect(col.page).toBe(0)
  })
})

describe('fillRect', () => {
  it('emits a fill operator with rounded operands', () => {
    const ops: string[] = []
    fillRect(ops, 10, 20.126, 30, 40, '0 0 0')
    expect(ops).toEqual(['0 0 0 rg 10 20.13 30 40 re f'])
  })
})
