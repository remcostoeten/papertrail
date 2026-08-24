import { parseDocument, parseRels } from './docx'
import { blocksToResume } from './to-resume'
import { entryText, readZip } from './zip'
import type { ImportResult } from './types'

const DOCUMENT = 'word/document.xml'
const RELS = 'word/_rels/document.xml.rels'

/**
 * Reads the text of a `.docx` into a resume. Layout, styling and images are dropped:
 * what survives is the wording, the section structure and the tables.
 */
export async function importDocx(buffer: ArrayBuffer): Promise<ImportResult> {
    let entries
    try {
        entries = await readZip(buffer)
    } catch {
        throw new Error('This file is not a Word document. Export it as .docx and try again.')
    }

    const xml = entryText(entries, DOCUMENT)
    if (!xml) {
        throw new Error('This .docx has no document body — it may be an older .doc renamed.')
    }

    const rels = entryText(entries, RELS)
    const blocks = parseDocument(xml, rels ? parseRels(rels) : new Map<string, string>())
    if (!blocks.length) throw new Error('This document appears to be empty.')

    return blocksToResume(blocks)
}

/**
 * Reads the text of a PDF into a resume. A PDF only records where glyphs were painted, so
 * lines, columns, bullets and headings are all inferred from geometry — the wording is
 * reliable, everything above it is a guess the author has to check.
 *
 * The reader is a whole PDF parser and most sessions never import one, so it is pulled in
 * only when someone actually picks a file.
 */
export async function importPdf(buffer: ArrayBuffer): Promise<ImportResult> {
    const { readPdfText } = await import('./pdf/index')
    const { blocks, warnings } = await readPdfText(buffer)
    const result = blocksToResume(blocks)
    return { ...result, warnings: [...warnings, ...result.warnings] }
}
