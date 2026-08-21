import { describe, expect, it } from 'vitest'
import {
  applicationFromDraft,
  applicationTarget,
  isApplication,
  targetParts,
} from '@/core/application'
import { defaultResume } from '@/core/state'
import type { Application, Draft } from '@/core/types'

function draft(extra: Partial<Draft> = {}): Draft {
  return {
    id: 'draft',
    name: 'Resume',
    updated: 1000,
    data: defaultResume(),
    ...extra,
  }
}

describe('application metadata', () => {
  it('derives an application from a legacy tailoring target', () => {
    expect(
      applicationFromDraft(draft({ baseId: 'base', target: 'Acme — Senior Engineer' })),
    ).toEqual({
      company: 'Acme',
      role: 'Senior Engineer',
      url: '',
      stage: 'preparing',
      appliedAt: '',
      notes: '',
    })
  })

  it('keeps role separators after splitting the company', () => {
    expect(targetParts('Acme - Staff Engineer — Platform')).toEqual({
      company: 'Acme',
      role: 'Staff Engineer — Platform',
    })
  })

  it('builds a compact target from available fields', () => {
    const application: Application = {
      company: '',
      role: 'Product Engineer',
      url: '',
      stage: 'preparing',
      appliedAt: '',
      notes: '',
    }
    expect(applicationTarget(application)).toBe('Product Engineer')
  })

  it('rejects unknown stages at import boundaries', () => {
    expect(
      isApplication({
        company: 'Acme',
        role: 'Engineer',
        url: '',
        stage: 'maybe',
        appliedAt: '',
        notes: '',
      }),
    ).toBe(false)
  })
})
