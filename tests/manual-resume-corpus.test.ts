// @vitest-environment jsdom
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { importDocx, importPdf } from '@/import'
import { buildPdfDoc } from '@/pdf/build-doc'
import { resumeText } from '@/pdf/coverage'
import { createFontSet } from '@/pdf/fonts'
import { serializePdf } from '@/pdf/serialize'
import type { PdfPhoto } from '@/pdf/photo'
import type { Resume, TemplateKey } from '@/core/types'
import { loadTestFonts } from './helpers/fonts'

type CorpusCase = {
    file: string
    template: TemplateKey
    photo?: boolean
}

type CorpusResult = {
    file: string
    importedName?: string
    pages?: number
    sourceCharacters?: number
    template: TemplateKey
    warnings?: string[]
    error?: string
}

const corpusDir = process.env['RESUME_CORPUS_DIR']
const outputDir = process.env['RESUME_OUTPUT_DIR']
const photoPath = process.env['RESUME_PHOTO_PATH']

const cases: CorpusCase[] = [
    { file: 'markdown-resume/resume.pdf', template: 'plain' },
    { file: 'markdown-resume/resume.docx', template: 'classic' },
    { file: 'gary/templates/resume_word_template.docx', template: 'ledger' },
    { file: 'ats-safe/example/resume.pdf', template: 'compact' },
    { file: 'huseyinkozan-cv/huseyinkozan_en.pdf', template: 'split' },
    { file: 'huseyinkozan-cv/huseyinkozan.pdf', template: 'latex' },
    {
        file: 'huseyinkozan-cv/latex/araclar/moderncv-1.5.1/examples/template_oldstyle_grey.pdf',
        template: 'classic'
    },
    {
        file: 'huseyinkozan-cv/latex/araclar/moderncv-1.5.1/examples/template_banking_red.pdf',
        template: 'plain'
    },
    { file: 'europass-legacy.pdf', template: 'ledger' },
    { file: 'europass-template.pdf', template: 'compact' },
    { file: 'europass-guidance.pdf', template: 'plain' },
    { file: 'yixi-cai.pdf', template: 'latex' },
    { file: 'james-meyer.pdf', template: 'classic' },
    { file: 'google-academic-long.docx', template: 'plain' },
    { file: 'google-accented-cv.docx', template: 'classic' },
    { file: 'google-sidebar-cv.docx', template: 'split', photo: true },
    { file: 'huseyinkozan.docx', template: 'ledger' }
]

function exactBuffer(bytes: Buffer): ArrayBuffer {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

async function importResume(path: string): Promise<{
    name: string
    resume: Resume
    warnings: string[]
}> {
    const bytes = readFileSync(path)
    const result =
        extname(path).toLowerCase() === '.docx'
            ? await importDocx(exactBuffer(bytes))
            : await importPdf(exactBuffer(bytes))
    return result
}

function photoFixture(): PdfPhoto | null {
    if (!photoPath) return null
    return { bytes: new Uint8Array(readFileSync(photoPath)), w: 5120, h: 2880 }
}

function exportResume(state: Resume, name: string, photo: PdfPhoto | null): Uint8Array {
    const fonts = createFontSet()
    const doc = buildPdfDoc(state, photo, fonts)
    return serializePdf(doc, photo, {
        title: name,
        author: state.personal.name || name,
        subject: state.personal.title || 'Resume',
        lang: state.settings.lang || 'en',
        now: 1_700_000_000
    })
}

describe.skipIf(!corpusDir || !outputDir)('manual real-world resume corpus', () => {
    it('imports and exports every document', async () => {
        await loadTestFonts()
        mkdirSync(outputDir as string, { recursive: true })
        const results: CorpusResult[] = []

        for (const corpusCase of cases) {
            try {
                const imported = await importResume(join(corpusDir as string, corpusCase.file))
                const state: Resume = {
                    ...imported.resume,
                    settings: { ...imported.resume.settings, template: corpusCase.template }
                }
                const photo = corpusCase.photo ? photoFixture() : null
                const bytes = exportResume(state, imported.name, photo)
                const stem = basename(corpusCase.file, extname(corpusCase.file))
                const outputName = `${String(results.length + 1).padStart(2, '0')}-${stem}`
                const text = resumeText(state)
                const pdf = Buffer.from(bytes).toString('latin1')
                const pages = (pdf.match(/\/Type \/Page[^s]/g) ?? []).length

                writeFileSync(join(outputDir as string, `${outputName}.pdf`), bytes)
                writeFileSync(join(outputDir as string, `${outputName}.expected.txt`), text)
                results.push({
                    file: corpusCase.file,
                    importedName: imported.name,
                    pages,
                    sourceCharacters: text.length,
                    template: corpusCase.template,
                    warnings: imported.warnings
                })
            } catch (error) {
                results.push({
                    file: corpusCase.file,
                    template: corpusCase.template,
                    error: error instanceof Error ? error.message : String(error)
                })
            }
        }

        writeFileSync(
            join(outputDir as string, 'import-results.json'),
            JSON.stringify(results, null, 2)
        )
        expect(results.filter(result => result.error)).toEqual([])
    }, 120_000)
})
