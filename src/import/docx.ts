import type { DocBlock, DocParagraph, DocRun, DocTable } from './types'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

function local(node: Element): string {
  return node.localName
}

function isW(node: Element, name: string): boolean {
  return node.localName === name && (node.namespaceURI === W || node.namespaceURI === null)
}

function attr(node: Element, name: string): string {
  return node.getAttributeNS(W, name) ?? node.getAttribute(`w:${name}`) ?? ''
}

function childOf(node: Element, name: string): Element | null {
  for (const child of Array.from(node.children)) {
    if (isW(child, name)) return child
  }
  return null
}

/** Maps relationship ids to their targets, so a hyperlink keeps its URL. */
export function parseRels(xml: string): Map<string, string> {
  const map = new Map<string, string>()
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  Array.from(doc.getElementsByTagName('*')).forEach(node => {
    if (local(node) !== 'Relationship') return
    const id = node.getAttribute('Id')
    const target = node.getAttribute('Target')
    if (id && target) map.set(id, target)
  })
  return map
}

function runText(run: Element): string {
  let text = ''
  Array.from(run.children).forEach(child => {
    if (isW(child, 't')) text += child.textContent ?? ''
    else if (isW(child, 'tab')) text += '\t'
    else if (isW(child, 'br')) text += '\n'
  })
  return text
}

function marked(run: Element, name: string): boolean {
  const props = childOf(run, 'rPr')
  if (!props) return false
  const mark = childOf(props, name)
  if (!mark) return false
  const value = attr(mark, 'val')
  return value !== '0' && value !== 'false'
}

function runsOf(parent: Element, rels: Map<string, string>, href?: string): DocRun[] {
  const runs: DocRun[] = []
  Array.from(parent.children).forEach(child => {
    if (isW(child, 'hyperlink')) {
      const id = child.getAttributeNS(R, 'id') ?? child.getAttribute('r:id') ?? ''
      runs.push(...runsOf(child, rels, rels.get(id) ?? href))
      return
    }
    if (isW(child, 'r')) {
      const text = runText(child)
      if (!text) return
      runs.push({
        text,
        bold: marked(child, 'b'),
        italic: marked(child, 'i'),
        ...(href ? { href } : {}),
      })
      return
    }
    if (child.children.length) runs.push(...runsOf(child, rels, href))
  })
  return runs
}

function paragraphOf(node: Element, rels: Map<string, string>): DocParagraph {
  const props = childOf(node, 'pPr')
  const styleNode = props ? childOf(props, 'pStyle') : null
  const runs = runsOf(node, rels)
  return {
    kind: 'p',
    style: (styleNode ? attr(styleNode, 'val') : '').toLowerCase(),
    runs,
    text: runs
      .map(run => run.text)
      .join('')
      .trim(),
    bullet: Boolean(props && childOf(props, 'numPr')),
  }
}

function cellText(cell: Element, rels: Map<string, string>): string {
  const lines: string[] = []
  function collect(node: Element): void {
    Array.from(node.children).forEach(child => {
      if (isW(child, 'p')) {
        const text = paragraphOf(child, rels).text.trim()
        if (text) lines.push(text)
        return
      }
      collect(child)
    })
  }
  collect(cell)
  return lines.join('\n')
}

function rowsOf(node: Element): Element[] {
  return Array.from(node.children).filter(child => isW(child, 'tr'))
}

function cellsOf(row: Element): Element[] {
  return Array.from(row.children).filter(child => isW(child, 'tc'))
}

function tableOf(node: Element, rels: Map<string, string>): DocTable {
  const rows: string[][] = []
  rowsOf(node).forEach(row => {
    const cells = cellsOf(row).map(cell => cellText(cell, rels))
    if (cells.length) rows.push(cells)
  })
  return { kind: 'table', rows }
}

/**
 * Word builds page furniture out of tables — a banner, a coloured section bar, a
 * two-column band — and the real content sits inside them. A table whose every row
 * carries at most one filled cell holds no columns worth keeping, so it is walked
 * through as scaffolding instead of being read as data.
 */
function isLayoutTable(node: Element, rels: Map<string, string>): boolean {
  return rowsOf(node).every(row => cellsOf(row).filter(cell => cellText(cell, rels)).length <= 1)
}

function walk(node: Element, rels: Map<string, string>, out: DocBlock[]): void {
  Array.from(node.children).forEach(child => {
    if (isW(child, 'p')) {
      const para = paragraphOf(child, rels)
      if (para.text) out.push(para)
      return
    }
    if (isW(child, 'tbl')) {
      if (isLayoutTable(child, rels)) {
        rowsOf(child).forEach(row => cellsOf(row).forEach(cell => walk(cell, rels, out)))
        return
      }
      const table = tableOf(child, rels)
      if (table.rows.length) out.push(table)
      return
    }
    walk(child, rels, out)
  })
}

/** Reads `word/document.xml` into an ordered list of paragraphs and leaf tables. */
export function parseDocument(xml: string, rels: Map<string, string> = new Map()): DocBlock[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) {
    throw new Error('This Word document could not be read: its XML is malformed.')
  }
  const body = doc.documentElement ? childOf(doc.documentElement, 'body') : null
  const out: DocBlock[] = []
  walk(body ?? doc.documentElement, rels, out)
  return out
}
