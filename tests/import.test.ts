// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { parseDocument, parseRels } from '@/import/docx'
import { blocksToResume } from '@/import/to-resume'
import type { MatrixSection, Resume } from '@/core/types'

const NS =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'

function doc(body: string): string {
    return `<?xml version="1.0"?><w:document ${NS}><w:body>${body}</w:body></w:document>`
}

type RunOptions = { bold?: boolean; italic?: boolean }

function run(text: string, opts: RunOptions = {}): string {
    const marks = `${opts.bold ? '<w:b/>' : ''}${opts.italic ? '<w:i/>' : ''}`
    return `<w:r>${marks ? `<w:rPr>${marks}</w:rPr>` : ''}<w:t>${text}</w:t></w:r>`
}

function para(text: string, opts: RunOptions & { style?: string; bullet?: boolean } = {}): string {
    const props = [
        opts.style ? `<w:pStyle w:val="${opts.style}"/>` : '',
        opts.bullet ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''
    ].join('')
    return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${run(text, opts)}</w:p>`
}

function table(rows: string[][]): string {
    const body = rows
        .map(cells => `<w:tr>${cells.map(cell => `<w:tc>${para(cell)}</w:tc>`).join('')}</w:tr>`)
        .join('')
    return `<w:tbl>${body}</w:tbl>`
}

/** A table whose cells are given as raw XML, for nesting and for picture bullets. */
function band(rows: string[][]): string {
    const body = rows
        .map(cells => `<w:tr>${cells.map(cell => `<w:tc>${cell}</w:tc>`).join('')}</w:tr>`)
        .join('')
    return `<w:tbl>${body}</w:tbl>`
}

const MARKER = '<w:p><w:r><w:drawing/></w:r></w:p>'

function importXml(body: string, rels = new Map<string, string>()): Resume {
    return blocksToResume(parseDocument(doc(body), rels)).resume
}

describe('reading the document', () => {
    it('keeps paragraph order, styles, marks and bullets', () => {
        const blocks = parseDocument(
            doc(
                para('Title', { style: 'Heading1' }) +
                    para('Body', { italic: true }) +
                    para('One', { bullet: true })
            )
        )
        expect(blocks).toHaveLength(3)
        expect(blocks[0]).toMatchObject({ kind: 'p', style: 'heading1', text: 'Title' })
        expect(blocks[1]).toMatchObject({ text: 'Body' })
        expect((blocks[1] as { runs: { italic: boolean }[] }).runs[0]?.italic).toBe(true)
        expect(blocks[2]).toMatchObject({ bullet: true })
    })

    it('drops empty paragraphs', () => {
        expect(parseDocument(doc('<w:p/>' + para('Kept')))).toHaveLength(1)
    })

    it('reads a table as rows of cells', () => {
        const blocks = parseDocument(
            doc(
                table([
                    ['A', 'B'],
                    ['1', '2']
                ])
            )
        )
        expect(blocks[0]).toEqual({
            kind: 'table',
            rows: [
                ['A', 'B'],
                ['1', '2']
            ]
        })
    })

    it('walks through a layout table instead of reading it as data', () => {
        const blocks = parseDocument(doc(table([['Vince de Leeuw'], ['SAP IBP Consultant']])))
        expect(blocks.map(b => (b.kind === 'p' ? b.text : 'TABLE'))).toEqual([
            'Vince de Leeuw',
            'SAP IBP Consultant'
        ])
    })

    it('treats a row with one filled cell and one blank as layout', () => {
        const blocks = parseDocument(doc(table([['Work experience', '']])))
        expect(blocks[0]?.kind).toBe('p')
    })

    it('splices a nested grid into its outer row rather than fusing it into one cell', () => {
        const inner = table([
            ['Master Finance', 'Tilburg University', '2016'],
            ['Vwo', 'Frencken College', '2011']
        ])
        const blocks = parseDocument(
            doc(
                band([
                    [para('Educations'), para('Education'), para('Institution'), para('Year')],
                    ['', inner]
                ])
            )
        )
        expect(blocks[0]).toEqual({
            kind: 'table',
            rows: [
                ['Educations', 'Education', 'Institution', 'Year'],
                ['', 'Master Finance', 'Tilburg University', '2016'],
                ['', 'Vwo', 'Frencken College', '2011']
            ]
        })
    })

    it('trims a spliced row of leading blanks so it lines up under the plain rows', () => {
        const blocks = parseDocument(
            doc(
                band([
                    ['', para('Level'), para('Experience')],
                    [para('Focus'), table([['', 'Senior', '6+ years']])]
                ])
            )
        )
        expect(blocks[0]).toEqual({
            kind: 'table',
            rows: [
                ['', 'Level', 'Experience'],
                ['Focus', 'Senior', '6+ years']
            ]
        })
    })

    it('reads a picture-bulleted table as bullets', () => {
        const blocks = parseDocument(
            doc(
                band([
                    [MARKER, para('One')],
                    [MARKER, para('Two')]
                ])
            )
        )
        expect(blocks).toMatchObject([
            { text: 'One', bullet: true },
            { text: 'Two', bullet: true }
        ])
    })

    it('walks a label band through, keeping the label as a line of its own', () => {
        const list = band([
            [MARKER, para('Analytical')],
            [MARKER, para('Team player')]
        ])
        const blocks = parseDocument(doc(band([[para('Strengths'), list]])))
        expect(blocks).toMatchObject([
            { text: 'Strengths', bullet: false },
            { text: 'Analytical', bullet: true },
            { text: 'Team player', bullet: true }
        ])
    })

    it('walks a two-column band of body copy through, bullets and marks intact', () => {
        const left = para(
            'A paragraph long enough that nobody would mistake it for a data cell, running on ' +
                'well past the point where a column label would have stopped.'
        )
        const right =
            para('The role included:', { bold: true }) + band([[MARKER, para('Setting things up')]])
        const blocks = parseDocument(doc(band([[left, right]])))
        expect(blocks).toMatchObject([
            { kind: 'p', bullet: false },
            { kind: 'p', text: 'The role included:', bullet: false },
            { kind: 'p', text: 'Setting things up', bullet: true }
        ])
        expect((blocks[1] as { runs: { bold: boolean }[] }).runs[0]?.bold).toBe(true)
    })

    it('keeps a two-column table of short cells as data', () => {
        const blocks = parseDocument(
            doc(
                table([
                    ['Skills', 'TypeScript, Go'],
                    ['Tools', 'Vite, Vitest']
                ])
            )
        )
        expect(blocks[0]?.kind).toBe('table')
    })

    it('resolves a hyperlink through the relationships file', () => {
        const rels = parseRels(
            `<?xml version="1.0"?><Relationships><Relationship Id="rId7" Target="https://example.com/cv"/></Relationships>`
        )
        const blocks = parseDocument(
            doc(`<w:p><w:hyperlink r:id="rId7">${run('my site')}</w:hyperlink></w:p>`),
            rels
        )
        expect(blocks[0]).toMatchObject({ text: 'my site' })
        expect((blocks[0] as { runs: { href?: string }[] }).runs[0]?.href).toBe(
            'https://example.com/cv'
        )
    })

    it('rejects malformed xml with a readable message', () => {
        expect(() => parseDocument('<w:document><w:body>')).toThrow(/could not be read/)
    })
})

describe('mapping to a resume', () => {
    it('links a bare url in the copy and keeps a real hyperlink as it was', () => {
        const rels = parseRels(
            `<?xml version="1.0"?><Relationships><Relationship Id="rId7" Target="https://example.com/cv"/></Relationships>`
        )
        const resume = importXml(
            para('Vince de Leeuw') +
                para('Profile', { bold: true }) +
                para('Work at github.com/vince, mail vince@example.com.') +
                `<w:p><w:hyperlink r:id="rId7">${run('my site')}</w:hyperlink></w:p>`,
            rels
        )
        const summary = resume.sections[0]
        const text = summary && 'text' in summary ? summary.text : ''
        expect(text).toContain('<a href="https://github.com/vince">github.com/vince</a>')
        expect(text).toContain('<a href="mailto:vince@example.com">vince@example.com</a>')
        expect(text).toContain('<a href="https://example.com/cv">my site</a>')
    })

    it('takes the name and job title from the first two lines', () => {
        const resume = importXml(
            para('Vince de Leeuw') +
                para('SAP IBP Consultant') +
                para('Work experience', { bold: true })
        )
        expect(resume.personal.name).toBe('Vince de Leeuw')
        expect(resume.personal.title).toBe('SAP IBP Consultant')
    })

    it('finds an email, a phone number and a labelled LinkedIn URL', () => {
        const resume = importXml(
            para('Sam de Vries') +
                para('Developer') +
                para('sam@example.com') +
                para('+31 6 1234 5678') +
                para('https://www.linkedin.com/in/samdevries')
        )
        const labels = resume.personal.contacts.map(c => c.label)
        expect(labels).toContain('Email')
        expect(labels).toContain('Phone')
        expect(resume.personal.contacts.find(c => c.label === 'LinkedIn')?.value).toContain(
            'linkedin'
        )
    })

    it('keeps text above the first heading as a Profile section', () => {
        const resume = importXml(
            para('Sam de Vries') +
                para('Developer') +
                para('A developer who has been doing this for a while and likes shipping things.') +
                para('Work experience', { bold: true }) +
                table([
                    ['Engineer', 'Nova Labs'],
                    ['period', '2022 - Now']
                ])
        )
        const first = resume.sections[0]
        expect(first?.type).toBe('summary')
        expect(first?.type === 'summary' && first.text).toContain('likes shipping')
    })

    it('reads a job from its header table and attaches the prose beneath it', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Work experience', { bold: true }) +
                table([
                    ['Functional Engineer', 'Signify'],
                    ['period', 'June 2022 - Now']
                ]) +
                para('Owned authorisation for the planning platform.', { bullet: true })
        )
        const section = resume.sections.find(s => s.type === 'experience')
        expect(section?.type).toBe('experience')
        const entry = section?.type === 'experience' ? section.entries[0] : null
        expect(entry).toMatchObject({
            role: 'Functional Engineer',
            org: 'Signify',
            start: 'June 2022'
        })
        expect(entry?.end).toBe('Now')
        expect(entry?.desc).toContain('<ul><li>Owned authorisation')
    })

    it('does not mistake a paragraph of prose in a table for an entry', () => {
        const prose =
            'At the beginning of 2020 the team started a full-scope implementation project, ' +
            'which ran for two years and involved every planning module in the business.'
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Work experience', { bold: true }) +
                table([
                    ['Consultant', 'Experis'],
                    ['period', '2020 - 2022']
                ]) +
                table([[prose]])
        )
        const section = resume.sections.find(s => s.type === 'experience')
        const entries = section?.type === 'experience' ? section.entries : []
        expect(entries).toHaveLength(1)
        expect(entries[0]?.desc).toContain('full-scope')
    })

    it('turns a two-column language table into language entries', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Languages', { bold: true }) +
                table([
                    ['Language', 'Level'],
                    ['Dutch', 'Native'],
                    ['English', 'Fluent']
                ])
        )
        const section = resume.sections.find(s => s.type === 'languages')
        expect(section?.type === 'languages' && section.entries).toEqual([
            expect.objectContaining({ lang: 'Dutch', level: 'Native' }),
            expect.objectContaining({ lang: 'English', level: 'Fluent' })
        ])
    })

    it('falls back to a table when languages carry more than one level column', () => {
        const result = blocksToResume(
            parseDocument(
                doc(
                    para('Sam') +
                        para('Dev') +
                        para('Language skills', { bold: true }) +
                        table([
                            ['Language', 'Speaking', 'Writing'],
                            ['Dutch', 'Native', 'Native']
                        ])
                )
            )
        )
        const section = result.resume.sections.find(s => s.type === 'matrix') as MatrixSection
        expect(section.columns.map(c => c.label)).toEqual(['Language', 'Speaking', 'Writing'])
        expect(section.rows[0]?.cells).toEqual(['Dutch', 'Native', 'Native'])
        expect(result.warnings.join(' ')).toContain('more than two columns')
    })

    it('imports a knowledge matrix as a headed table with subheadings', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Knowledge matrix', { bold: true }) +
                table([
                    ['Skill', 'Level', 'Experience'],
                    ['Process knowledge', '', ''],
                    ['SAP IBP', 'Senior', '6+ years']
                ])
        )
        const section = resume.sections.find(s => s.type === 'matrix') as MatrixSection
        expect(section.columns.map(c => c.label)).toEqual(['Skill', 'Level', 'Experience'])
        expect(section.rows[0]).toMatchObject({ kind: 'subhead', cells: ['Process knowledge'] })
        expect(section.rows[1]?.cells).toEqual(['SAP IBP', 'Senior', '6+ years'])
    })

    it('keeps its own heading when the table names columns rather than itself', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Knowledge matrix', { bold: true }) +
                table([
                    ['', 'Level', 'Experience'],
                    ['SAP IBP', 'Senior', '6+ years']
                ])
        )
        expect(resume.sections.find(s => s.type === 'matrix')?.title).toBe('Knowledge matrix')
    })

    it('drops a matrix column that is blank from its header down', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Knowledge matrix', { bold: true }) +
                table([
                    ['Skill', '', 'Level'],
                    ['SAP IBP', '', 'Senior']
                ])
        )
        const section = resume.sections.find(s => s.type === 'matrix') as MatrixSection
        expect(section.columns.map(c => c.label)).toEqual(['Skill', 'Level'])
        expect(section.rows[0]?.cells).toEqual(['SAP IBP', 'Senior'])
    })

    it('drops a line that only repeats a contact already in the header', () => {
        const resume = importXml(
            para('Sam de Vries') +
                para('Developer') +
                para('LinkedIn https://www.linkedin.com/in/samdevries') +
                para('Work experience', { bold: true }) +
                para('Developer', { bold: true })
        )
        expect(resume.personal.contacts.map(c => c.label)).toContain('LinkedIn')
        expect(resume.sections.some(s => s.type === 'summary')).toBe(false)
    })

    it('reads an education table into dated entries', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Education', { bold: true }) +
                table([
                    ['Education', 'Institution', 'Year'],
                    ['Master Finance', 'Tilburg University', '2016']
                ])
        )
        const section = resume.sections.find(s => s.type === 'education')
        const entry = section?.type === 'education' ? section.entries[0] : null
        expect(entry).toMatchObject({
            role: 'Master Finance',
            org: 'Tilburg University',
            start: '2016'
        })
    })

    it('collects a bulleted strengths list into a skills section', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Strengths', { bold: true }) +
                para('Analytical', { bullet: true }) +
                para('Team player', { bullet: true })
        )
        const section = resume.sections.find(s => s.type === 'skills')
        expect(section?.type === 'skills' && section.skills).toBe('Analytical, Team player')
    })

    it('escapes markup in the source text', () => {
        const resume = importXml(
            para('Sam') +
                para('Dev') +
                para('Profile', { bold: true }) +
                para('a &lt;script&gt; tag')
        )
        const section = resume.sections.find(s => s.type === 'summary')
        expect(section?.type === 'summary' && section.text).toContain('&lt;script&gt;')
        expect(section?.type === 'summary' && section.text).not.toContain('<script>')
    })

    it('warns rather than silently guessing on an unknown heading', () => {
        const result = blocksToResume(
            parseDocument(
                doc(
                    para('Sam') +
                        para('Dev') +
                        para('Referenties', { bold: true }) +
                        para('On request')
                )
            )
        )
        expect(result.warnings.join(' ')).toContain('Referenties')
    })

    it('falls back to one summary when nothing is recognised', () => {
        const result = blocksToResume(
            parseDocument(doc(para('just some loose text that is not a heading at all')))
        )
        expect(result.resume.sections[0]?.type).toBe('summary')
        expect(result.warnings.join(' ')).toContain('No sections were recognised')
    })
})
