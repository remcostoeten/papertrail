// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { defaultResume } from '@/core/state'
import { buildDocx } from '@/interchange/docx'
import { crc32, writeZip } from '@/interchange/zip-write'
import { importDocx } from '@/import/index'
import { entryText, readZip } from '@/import/zip'
import type { Resume, Section } from '@/core/types'
import { withRichText, withTable } from './helpers/fixture'

async function unpack(resume: Resume) {
    const bytes = buildDocx(resume)
    const entries = await readZip(new Uint8Array(bytes).buffer)
    const document = entryText(entries, 'word/document.xml') ?? ''
    const rels = entryText(entries, 'word/_rels/document.xml.rels') ?? ''
    return { bytes, entries, document, rels }
}

function flagged(resume: Resume, type: Section['type'], flags: Partial<Section>): Resume {
    return {
        ...resume,
        sections: resume.sections.map(sec =>
            sec.type === type ? ({ ...sec, ...flags } as Section) : sec
        )
    }
}

describe('zip writer', () => {
    it('computes the standard CRC-32', () => {
        expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
        expect(crc32(new Uint8Array())).toBe(0)
    })

    it('produces an archive the importer’s reader can open, byte for byte the same each time', async () => {
        const files = [
            { name: 'a.txt', data: 'hello' },
            { name: 'dir/b.bin', data: new Uint8Array([1, 2, 3, 250]) }
        ]
        const once = writeZip(files)
        const twice = writeZip(files)
        expect(Buffer.from(once).equals(Buffer.from(twice))).toBe(true)
        const entries = await readZip(new Uint8Array(once).buffer)
        expect(entryText(entries, 'a.txt')).toBe('hello')
        expect(Array.from(entries.get('dir/b.bin') ?? [])).toEqual([1, 2, 3, 250])
    })
})

describe('buildDocx', () => {
    it('packs the parts Word needs', async () => {
        const { entries } = await unpack(defaultResume())
        const names = Array.from(entries.keys())
        expect(names).toEqual(
            expect.arrayContaining([
                '[Content_Types].xml',
                '_rels/.rels',
                'word/document.xml',
                'word/styles.xml',
                'word/numbering.xml',
                'word/_rels/document.xml.rels'
            ])
        )
        const types = entryText(entries, '[Content_Types].xml') ?? ''
        expect(types).toContain('/word/document.xml')
        expect(types).toContain('/word/numbering.xml')
    })

    it('writes the name, title, contacts and section headings as text', async () => {
        const { document } = await unpack(defaultResume())
        expect(document).toContain('Sam de Vries')
        expect(document).toContain('Frontend Developer')
        expect(document).toContain('sam@example.com')
        expect(document).toContain('<w:pStyle w:val="Heading1"/>')
        expect(document).toContain('>Experience<')
        expect(document).toContain('>Nova Labs · Amsterdam<')
        expect(document).toContain('>2022 — Present<')
    })

    it('carries the page size and margins from the settings', async () => {
        const a4 = await unpack(defaultResume())
        expect(a4.document).toContain('<w:pgSz w:w="11906" w:h="16838"/>')
        const letter = defaultResume()
        letter.settings.pageSize = 'letter'
        letter.settings.margin = 'narrow'
        const { document } = await unpack(letter)
        expect(document).toContain('<w:pgSz w:w="12240" w:h="15840"/>')
        expect(document).toContain('w:left="680"')
    })

    it('escapes markup in author text', async () => {
        const resume = defaultResume()
        resume.personal.name = 'Ada <Lovelace> & Co'
        const { document } = await unpack(resume)
        expect(document).toContain('Ada &lt;Lovelace&gt; &amp; Co')
        expect(document).not.toContain('<Lovelace>')
    })

    it('writes inline formatting in a one-line field as styled runs', async () => {
        const resume = defaultResume()
        resume.personal.title = 'Frontend <i>Developer</i> at <a href="https://nova.dev">Nova</a>'
        const { document, rels } = await unpack(resume)
        expect(document).toContain('<w:i/>')
        expect(document).toContain('>Developer<')
        expect(document).not.toContain('&lt;i&gt;')
        expect(document).toContain('<w:hyperlink r:id=')
        expect(rels).toContain('Target="https://nova.dev"')
    })

    it('turns rich descriptions into runs, lists and hyperlinks', async () => {
        const { document, rels } = await unpack(withRichText(defaultResume()))
        expect(document).toContain('<w:numPr>')
        expect(document).toContain('<w:b/>')
        expect(document).toContain('<w:hyperlink r:id="rId1">')
        expect(rels).toContain('TargetMode="External"')
        expect(rels).toMatch(/Target="https?:\/\//)
    })

    it('writes a headed matrix as a real table with a spanning subhead', async () => {
        const { document } = await unpack(withTable(defaultResume()))
        expect(document).toContain('<w:tbl>')
        expect(document).toContain('<w:gridSpan w:val="3"/>')
        expect(document).toContain('>Level<')
        expect(document).toContain('<w:jc w:val="right"/>')
    })

    it('maps the page-flow flags onto Word’s own paragraph properties', async () => {
        const plain = await unpack(defaultResume())
        expect(plain.document).not.toContain('<w:pageBreakBefore/>')
        expect(plain.document).not.toContain('<w:keepLines/>')

        const broken = await unpack(flagged(defaultResume(), 'education', { pageBreak: true }))
        expect(broken.document).toContain('<w:pageBreakBefore/>')

        const kept = await unpack(flagged(defaultResume(), 'experience', { keepTogether: true }))
        expect(kept.document).toContain('<w:keepLines/>')
    })

    it('skips hidden entries and invisible sections', async () => {
        const resume = defaultResume()
        resume.sections = resume.sections.map(sec => {
            if (sec.type === 'experience') {
                return {
                    ...sec,
                    entries: sec.entries.map((e, i) => (i ? { ...e, hidden: true } : e))
                }
            }
            if (sec.type === 'languages') return { ...sec, visible: false }
            return sec
        })
        const { document } = await unpack(resume)
        expect(document).toContain('Nova Labs')
        expect(document).not.toContain('Bright &amp; Co')
        expect(document).not.toContain('>Languages<')
    })

    it('round-trips through the .docx importer', async () => {
        const { bytes } = await unpack(defaultResume())
        const result = await importDocx(new Uint8Array(bytes).buffer)
        const resume = result.resume
        expect(resume.personal.name).toBe('Sam de Vries')
        expect(resume.personal.contacts.map(c => c.value)).toContain('sam@example.com')
        const titles = resume.sections.map(sec => sec.title)
        expect(titles).toEqual(
            expect.arrayContaining(['Profile', 'Experience', 'Education', 'Skills', 'Languages'])
        )
        const experience = resume.sections.find(sec => sec.type === 'experience')
        expect(experience && experience.type === 'experience' && experience.entries.length).toBe(2)
        if (experience?.type === 'experience') {
            expect(experience.entries[0]?.role).toBe('Senior Frontend Developer')
            expect(experience.entries[0]?.start).toBe('2022')
            expect(experience.entries[0]?.end).toBe('Present')
            expect(experience.entries[0]?.desc).toContain('customer dashboard')
        }
    })
})
