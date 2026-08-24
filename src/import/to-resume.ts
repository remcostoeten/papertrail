import { defaultResume } from '@/core/state'
import { linkifyHtml } from '@/shared/linkify'
import { escapeHtml, safeHref } from '@/shared/sanitize'
import { uid } from '@/shared/uid'
import type {
    ContactField,
    DetailEntry,
    LanguageEntry,
    MatrixRow,
    Resume,
    Section,
    TableColumn
} from '@/core/types'
import type { DocBlock, DocParagraph, DocRun, DocTable, ImportResult } from './types'

type Group = {
    title: string
    kind: SectionKind
    blocks: DocBlock[]
}

type SectionKind =
    | 'summary'
    | 'experience'
    | 'education'
    | 'skills'
    | 'interests'
    | 'languages'
    | 'matrix'
    | 'custom'

const HEADING_HINTS: { test: RegExp; kind: SectionKind }[] = [
    { test: /\b(profile|summary|about|profiel|samenvatting|over mij)\b/i, kind: 'summary' },
    {
        test: /\b(experience|employment|work|career|werkervaring|ervaring|loopbaan)\b/i,
        kind: 'experience'
    },
    {
        test: /\b(education|educations|academic|opleiding|opleidingen|studie)\b/i,
        kind: 'education'
    },
    { test: /\b(languages?|talen|taalvaardigheid)\b/i, kind: 'languages' },
    { test: /\b(matrix|knowledge|competenc|kennis)\b/i, kind: 'matrix' },
    { test: /\b(interests?|hobbies|hobby|interesses)\b/i, kind: 'interests' },
    {
        test: /\b(skills?|strengths?|expertise|vaardigheden|sterke punten)\b/i,
        kind: 'skills'
    },
    {
        test: /\b(certificat\w*|courses?|training|trainings?|cursussen|publications?|projects?)\b/i,
        kind: 'custom'
    }
]

const YEAR = /\b(19|20)\d{2}\b/
const OPEN_ENDED = /\b(now|present|current|heden|nu)\b/i
const RANGE_SPLIT = /\s*(?:–|—|-{1,2}|\bto\b|\btot\b|\buntil\b)\s*/
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
const PHONE = /(?:\+\d[\d\s()-]{7,}\d)/
const URL = /\b(?:https?:\/\/|www\.)[^\s,;]+|\b[\w-]+\.(?:com|nl|dev|io|org|net)\/[^\s,;]+/i

function isDateish(text: string): boolean {
    return YEAR.test(text) || OPEN_ENDED.test(text)
}

function splitRange(text: string): { start: string; end: string } {
    const parts = text.split(RANGE_SPLIT).filter(Boolean)
    if (parts.length >= 2) {
        return { start: (parts[0] ?? '').trim(), end: parts.slice(1).join(' ').trim() }
    }
    return { start: text.trim(), end: '' }
}

function isParagraph(block: DocBlock): block is DocParagraph {
    return block.kind === 'p'
}

function isTable(block: DocBlock): block is DocTable {
    return block.kind === 'table'
}

function allBold(para: DocParagraph): boolean {
    return para.runs.length > 0 && para.runs.every(run => run.bold || !run.text.trim())
}

/**
 * An entry title line: all bold, or a bold lead followed only by a date range — the way
 * most Word resumes (and our own .docx export) set "Role<tab>2020 — 2022".
 */
function boldLead(para: DocParagraph): { role: string; dates: string } | null {
    if (para.bullet || para.text.length >= 80) return null
    if (allBold(para)) return { role: para.text, dates: '' }
    let split = 0
    while (split < para.runs.length) {
        const run = para.runs[split]
        if (!run || !(run.bold || !run.text.trim())) break
        split += 1
    }
    if (!split) return null
    const role = para.runs
        .slice(0, split)
        .map(run => run.text)
        .join('')
        .trim()
    const dates = para.runs
        .slice(split)
        .map(run => run.text)
        .join('')
        .trim()
    if (!role || !dates || dates.length >= 40 || !isDateish(dates)) return null
    return { role, dates }
}

/** A short, unpunctuated, bold or styled line that introduces the blocks beneath it. */
function isHeading(para: DocParagraph): boolean {
    if (para.bullet) return false
    if (/^heading[1-6]?$/.test(para.style) || para.style === 'title') return true
    if (!para.text || para.text.length > 44) return false
    if (/[.;:]$/.test(para.text)) return false
    if (isDateish(para.text)) return false
    return allBold(para) || HEADING_HINTS.some(hint => hint.test.test(para.text))
}

function kindOf(title: string): SectionKind {
    return HEADING_HINTS.find(hint => hint.test.test(title))?.kind ?? 'custom'
}

function runHtml(run: DocRun): string {
    const href = run.href ? safeHref(run.href) : ''
    let html = href ? escapeHtml(run.text) : linkifyHtml(run.text)
    if (run.bold) html = `<b>${html}</b>`
    if (run.italic) html = `<i>${html}</i>`
    return href ? `<a href="${escapeHtml(href)}">${html}</a>` : html
}

function paraHtml(para: DocParagraph): string {
    const inner = para.runs.map(runHtml).join('')
    return inner || linkifyHtml(para.text)
}

/** Turns a run of paragraphs into the editor's rich text, keeping bullets as a list. */
function richOf(paras: DocParagraph[]): string {
    let html = ''
    let list: string[] = []

    function flush(): void {
        if (!list.length) return
        html += `<ul>${list.map(item => `<li>${item}</li>`).join('')}</ul>`
        list = []
    }

    paras.forEach(para => {
        if (para.bullet) {
            list.push(paraHtml(para))
            return
        }
        flush()
        html += `<p>${paraHtml(para)}</p>`
    })
    flush()
    return html
}

function contactsFrom(blocks: DocBlock[]): ContactField[] {
    const text = blocks
        .map(block => (isParagraph(block) ? block.text : block.rows.flat().join(' ')))
        .join('\n')
    const found: ContactField[] = []

    const email = EMAIL.exec(text)?.[0]
    if (email) found.push({ id: uid(), label: 'Email', value: email })

    const phone = PHONE.exec(text)?.[0]
    if (phone) found.push({ id: uid(), label: 'Phone', value: phone.trim() })

    const urls = text.match(new RegExp(URL, 'gi')) ?? []
    urls.slice(0, 3).forEach(raw => {
        const value = raw.replace(/[.,)]+$/, '')
        const label = /linkedin/i.test(value)
            ? 'LinkedIn'
            : /github/i.test(value)
              ? 'GitHub'
              : 'Website'
        if (found.some(c => c.label === label)) return
        found.push({ id: uid(), label, value })
    })

    return found.length ? found : [{ id: uid(), label: 'Email', value: '' }]
}

/** A line that only restates a detail already lifted into the header, such as "LinkedIn <url>". */
function isContactEcho(text: string, contacts: ContactField[]): boolean {
    const rest = contacts
        .filter(field => field.value)
        .reduce((acc, field) => acc.split(field.value).join(' ').split(field.label).join(' '), text)
    return rest !== text && !/[a-z0-9]/i.test(rest)
}

/** A leading row of short, year-free labels reads as a header rather than data. */
function headerRow(table: DocTable): string[] | null {
    const first = table.rows[0]
    if (!first || table.rows.length < 2) return null
    const usable = first.filter(Boolean)
    if (usable.length < 2) return null
    if (first.some(cell => YEAR.test(cell) || cell.length > 30)) return null
    return first
}

function dataRows(table: DocTable): string[][] {
    return headerRow(table) ? table.rows.slice(1) : table.rows
}

function toMatrixRows(rows: string[][], width: number): MatrixRow[] {
    return rows.map(cells => {
        const filled = cells.filter(Boolean)
        if (filled.length === 1 && cells.length > 1) {
            return { id: uid(), kind: 'subhead' as const, cells: [filled[0] ?? ''] }
        }
        return {
            id: uid(),
            cells: Array.from({ length: width }, (_unused, i) => cells[i] ?? '')
        }
    })
}

/** A column blank from its header to its last row is grid scaffolding, not a column. */
function filledColumns(header: string[] | null, rows: string[][], width: number): number[] {
    const kept = Array.from({ length: width }, (_unused, i) => i).filter(
        i => (header?.[i] ?? '') !== '' || rows.some(row => (row[i] ?? '') !== '')
    )
    return kept.length >= 2 ? kept : Array.from({ length: width }, (_unused, i) => i)
}

function matrixSection(title: string, table: DocTable): Section {
    const full = headerRow(table)
    const all = dataRows(table).filter(row => row.some(Boolean))
    const kept = filledColumns(
        full,
        all,
        Math.max(full?.length ?? 0, ...all.map(row => row.length), 2)
    )
    const header = full ? kept.map(i => full[i] ?? '') : null
    const rows = all.map(row => kept.map(i => row[i] ?? ''))
    const width = Math.max(header?.length ?? 0, ...rows.map(row => row.length), 2)
    const columns: TableColumn[] = header
        ? Array.from({ length: width }, (_unused, i) => ({ id: uid(), label: header[i] ?? '' }))
        : []
    return {
        id: uid(),
        type: 'matrix',
        title,
        visible: true,
        columns,
        rows: toMatrixRows(rows, columns.length || 2)
    }
}

function detailEntries(table: DocTable): DetailEntry[] {
    return dataRows(table)
        .filter(cells => cells.some(Boolean))
        .map(cells => {
            const filled = cells.filter(Boolean)
            const dateIndex = filled.findIndex(cell => isDateish(cell) && cell.length < 30)
            const dates =
                dateIndex >= 0 ? splitRange(filled[dateIndex] ?? '') : { start: '', end: '' }
            const rest = filled.filter((_unused, i) => i !== dateIndex)
            return {
                id: uid(),
                role: rest[0] ?? '',
                org: rest[1] ?? '',
                loc: rest.slice(2).join(' · '),
                start: dates.start,
                end: dates.end,
                desc: ''
            }
        })
}

const PROSE_LENGTH = 90

/** Word wraps body copy in a table for layout; long cells are paragraphs, not data. */
function isProseTable(table: DocTable): boolean {
    return table.rows.flat().some(cell => cell.length > PROSE_LENGTH)
}

function proseParagraphs(table: DocTable): DocParagraph[] {
    return table.rows
        .flat()
        .flatMap(cell => cell.split('\n'))
        .map(text => text.trim())
        .filter(Boolean)
        .map(text => ({
            kind: 'p' as const,
            style: '',
            runs: [{ text, bold: false, italic: false }],
            text,
            bullet: false
        }))
}

const DATE_LABEL = /^(period|periode|duur|duration|dates?|datum)$/i

/**
 * Distinguishes one job's header block — role, employer, a `period` label and a date
 * range — from a listing table, where the first row names the columns and every row
 * below it is an entry of its own.
 */
function isEntryHeaderTable(table: DocTable): boolean {
    if (table.rows.flat().some(cell => DATE_LABEL.test(cell.trim()))) return true
    return table.rows.length <= 2 && !headerRow(table)
}

/** A header table for one job: the role, the employer, and a date range among the cells. */
function entryFromTable(table: DocTable): DetailEntry | null {
    const cells = table.rows
        .flat()
        .flatMap(cell => cell.split('\n'))
        .map(cell => cell.trim())
        .filter(Boolean)
    const dateIndex = cells.findIndex(cell => isDateish(cell) && cell.length < 30)
    if (dateIndex < 0) return null
    const dates = splitRange(cells[dateIndex] ?? '')
    const rest = cells.filter(
        (cell, i) => i !== dateIndex && !/^(period|periode|datum|date)$/i.test(cell)
    )
    return {
        id: uid(),
        role: rest[0] ?? '',
        org: rest[1] ?? '',
        loc: rest.slice(2).join(' · '),
        start: dates.start,
        end: dates.end,
        desc: ''
    }
}

function tagItems(blocks: DocBlock[]): string[] {
    const items: string[] = []
    blocks.forEach(block => {
        if (isTable(block)) {
            block.rows.flat().forEach(cell => cell.split('\n').forEach(part => items.push(part)))
            return
        }
        if (block.bullet || block.text.includes(',')) {
            block.text.split(',').forEach(part => items.push(part))
            return
        }
        items.push(block.text)
    })
    return items.map(item => item.trim()).filter(Boolean)
}

function languageEntries(table: DocTable): LanguageEntry[] {
    return dataRows(table)
        .filter(cells => cells[0])
        .map(cells => ({
            id: uid(),
            lang: cells[0] ?? '',
            level: cells.slice(1).filter(Boolean).join(' / ')
        }))
}

function experienceSection(group: Group, warn: (message: string) => void): Section {
    const entries: DetailEntry[] = []
    let pending: DocParagraph[] = []
    // Copy that arrives before any entry has been recognised. It is held rather than dropped:
    // an importer that cannot see bold — a PDF whose fonts are all one face, say — would
    // otherwise lose a whole section's wording without the author ever seeing it.
    const lead: DocParagraph[] = []

    function flush(): void {
        if (!pending.length) return
        const last = entries.at(-1)
        if (last) last.desc = richOf(pending)
        else lead.push(...pending)
        pending = []
    }

    group.blocks.forEach(block => {
        if (isTable(block)) {
            if (isProseTable(block)) {
                pending.push(...proseParagraphs(block))
                return
            }
            const entry = isEntryHeaderTable(block) ? entryFromTable(block) : null
            if (entry) {
                flush()
                entries.push(entry)
                return
            }
            detailEntries(block).forEach(found => {
                flush()
                entries.push(found)
            })
            return
        }
        const last = entries.at(-1)
        if (
            !block.bullet &&
            isDateish(block.text) &&
            block.text.length < 40 &&
            last &&
            !last.start
        ) {
            const dates = splitRange(block.text)
            last.start = dates.start
            last.end = dates.end
            return
        }
        const lead = boldLead(block)
        if (lead) {
            flush()
            const dates = lead.dates ? splitRange(lead.dates) : { start: '', end: '' }
            entries.push({
                id: uid(),
                role: lead.role,
                org: '',
                loc: '',
                start: dates.start,
                end: dates.end,
                desc: ''
            })
            return
        }
        pending.push(block)
    })
    flush()

    const base = { id: uid(), title: group.title, visible: true }
    if (lead.length) {
        const first = entries[0]
        if (!first) {
            warn(`No entries were recognised in “${group.title}”, so it came in as plain text.`)
            return { ...base, type: 'summary', text: richOf(lead) }
        }
        warn(`Text above the first entry in “${group.title}” was folded into it.`)
        first.desc = richOf(lead) + first.desc
    }

    return {
        ...base,
        type: group.kind === 'education' ? 'education' : 'experience',
        entries
    }
}

/**
 * The heading a table carries in its own first cell, when it has one. Only the leading
 * cell counts: a label further along the header row names a column, not the table.
 */
function tableTitle(table: DocTable, fallback: string): string {
    const first = headerRow(table)?.[0] ?? ''
    return first && first.length < 40 ? first : fallback
}

function sectionOf(group: Group, warn: (message: string) => void): Section[] {
    const paras = group.blocks.filter(isParagraph)
    const tables = group.blocks.filter(isTable)
    const base = { id: uid(), title: group.title, visible: true }

    if (group.kind === 'summary') {
        return [{ ...base, type: 'summary', text: richOf(paras) }]
    }
    if (group.kind === 'skills' || group.kind === 'interests') {
        const wide = tables.filter(table => table.rows.some(row => row.filter(Boolean).length > 1))
        const tags = tagItems(paras).join(', ')
        if (wide.length) {
            warn(
                `“${group.title}” held ${wide.length} table(s), which came in as their own sections.`
            )
        }
        return [
            ...(tags ? [{ ...base, type: group.kind, skills: tags } as Section] : []),
            ...wide.map(table => matrixSection(tableTitle(table, group.title), table))
        ]
    }
    if (group.kind === 'languages') {
        const table = tables[0]
        if (table && Math.max(...table.rows.map(row => row.filter(Boolean).length)) > 2) {
            warn(`“${group.title}” had more than two columns, so it came in as a table.`)
            return [matrixSection(group.title, table)]
        }
        const entries = table
            ? languageEntries(table)
            : paras.map(para => {
                  const parts = para.text.split(/\s*[—–:-]\s*/)
                  return { id: uid(), lang: parts[0] ?? '', level: parts.slice(1).join(' ') }
              })
        return [{ ...base, type: 'languages', entries }]
    }
    if (group.kind === 'matrix') {
        if (!tables.length) {
            warn(`“${group.title}” had no table, so it came in as plain text.`)
            return [{ ...base, type: 'summary', text: richOf(paras) }]
        }
        return tables.map(table => matrixSection(tableTitle(table, group.title), table))
    }
    if (group.kind === 'experience' || group.kind === 'education') {
        return [experienceSection(group, warn)]
    }

    const entries = tables.flatMap(detailEntries)
    if (entries.length) {
        return [{ ...base, type: 'custom', entries }]
    }
    if (!paras.length) return []
    return [{ ...base, type: 'summary', text: richOf(paras) }]
}

function groupBlocks(blocks: DocBlock[]): { intro: DocBlock[]; groups: Group[] } {
    const intro: DocBlock[] = []
    const groups: Group[] = []

    blocks.forEach(block => {
        const titleAtTop = isParagraph(block) && block.style === 'title' && !groups.length
        if (isParagraph(block) && isHeading(block) && !titleAtTop) {
            groups.push({ title: block.text, kind: kindOf(block.text), blocks: [] })
            return
        }
        const current = groups.at(-1)
        if (current) current.blocks.push(block)
        else intro.push(block)
    })

    return { intro, groups }
}

export function blocksToResume(blocks: DocBlock[]): ImportResult {
    const warnings: string[] = []
    function warn(message: string): void {
        if (!warnings.includes(message)) warnings.push(message)
    }

    const flat = blocks
    const contacts = contactsFrom(flat)
    const { intro, groups } = groupBlocks(flat)
    const introParas = intro.filter(isParagraph)

    const name = introParas[0]?.text ?? ''
    const title = introParas[1] && !isHeading(introParas[1]) ? introParas[1].text : ''
    if (!name) warn('No name was found at the top of the document.')

    const sections = groups.flatMap(group => {
        if (group.kind === 'custom') {
            warn(`“${group.title}” was not recognised, so it came in as a custom section.`)
        }
        return sectionOf(group, warn)
    })

    // Everything above the first heading is the name, the job title and — in most
    // templates — the profile paragraph, which would otherwise be thrown away.
    const consumed = new Set<DocBlock>(introParas.slice(0, title ? 2 : 1))
    const lead = intro.filter(
        block =>
            !consumed.has(block) && !(isParagraph(block) && isContactEcho(block.text, contacts))
    )
    const leadSections = sectionOf(
        { title: 'Profile', kind: 'summary', blocks: lead },
        warn
    ).filter(section => section.type !== 'summary' || section.text)
    sections.unshift(...leadSections)
    if (leadSections.length) {
        warn('Text above the first heading came in as a Profile section.')
    }

    if (!sections.length) {
        warn('No sections were recognised — the text came in as a single summary.')
        sections.push({
            id: uid(),
            type: 'summary',
            title: 'Profile',
            visible: true,
            text: richOf(flat.filter(isParagraph))
        })
    }

    const resume: Resume = {
        personal: {
            name,
            title,
            contacts
        },
        sections,
        settings: defaultResume().settings
    }

    return { resume, name: name || 'Imported draft', warnings }
}
