import type { Resume } from '@/core/types'

/** One run of text inside a paragraph, carrying only the marks the mapper cares about. */
export type DocRun = {
    text: string
    bold: boolean
    italic: boolean
    href?: string
}

export type DocParagraph = {
    kind: 'p'
    /** The Word style id, lowercased — `heading1`, `listparagraph`, and so on. */
    style: string
    runs: DocRun[]
    text: string
    bullet: boolean
}

export type DocTable = {
    kind: 'table'
    rows: string[][]
}

export type DocBlock = DocParagraph | DocTable

export type ImportResult = {
    resume: Resume
    name: string
    /** What the mapper guessed at or could not place, shown to the author after import. */
    warnings: string[]
}
