// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vite-plus/test'
import { defaultResume } from '@/core/state'
import { isDetailSection } from '@/core/types'
import type { Resume } from '@/core/types'
import { buildPdfDoc } from '@/pdf/build-doc'
import { createFontSet } from '@/pdf/fonts'
import { evaluateCandidates, tightenCandidates } from '@/ui/preview/tighten'
import { loadTestFonts } from './helpers/fonts'

beforeAll(loadTestFonts)

function pagesOf(state: Resume): number {
    return buildPdfDoc(state, null, createFontSet()).pages.length
}

/** The default resume with its experience entries repeated until it spills to a second page. */
function longResume(): Resume {
    const resume = defaultResume()
    const sections = resume.sections.map(section => {
        if (!isDetailSection(section) || section.type !== 'experience') return section
        const base = section.entries
        const repeated = [...base, ...base, ...base, ...base.slice(0, 1)].map((entry, i) => ({
            ...entry,
            id: `${entry.id}-${i}`
        }))
        return { ...section, entries: repeated }
    })
    return { ...resume, sections }
}

describe('tightenCandidates', () => {
    it('is non-empty for the default settings', () => {
        const resume = defaultResume()
        expect(tightenCandidates(resume).length).toBeGreaterThan(0)
    })

    it('skips no-op candidates when settings are already compact, narrow, and small', () => {
        const resume = defaultResume()
        resume.settings.spacing = 'compact'
        resume.settings.margin = 'narrow'
        resume.settings.size = 's'
        resume.settings.template = 'compact'

        const candidates = tightenCandidates(resume)
        for (const candidate of candidates) {
            const next = candidate.apply(resume.settings)
            expect(next).not.toEqual(resume.settings)
        }
    })

    it('drops the "one step denser" spacing option once already compact', () => {
        const resume = defaultResume()
        resume.settings.spacing = 'compact'
        const labels = tightenCandidates(resume).map(c => c.label)
        expect(labels).not.toContain('Denser spacing')
    })
})

describe('evaluateCandidates', () => {
    it('finds a candidate that fits a long resume in fewer pages than the original', () => {
        const resume = longResume()
        const originalPages = pagesOf(resume)
        expect(originalPages).toBeGreaterThan(1)

        const evaluated = evaluateCandidates(resume, createFontSet())
        expect(evaluated.length).toBeGreaterThan(0)
        expect(evaluated.some(e => e.pages < originalPages)).toBe(true)
    })

    it('never evaluates more candidates than tightenCandidates offers', () => {
        const resume = longResume()
        const total = tightenCandidates(resume).length
        const evaluated = evaluateCandidates(resume, createFontSet())
        expect(evaluated.length).toBeGreaterThan(0)
        expect(evaluated.length).toBeLessThanOrEqual(total)
    })
})
