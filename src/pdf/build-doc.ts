import { ACCENTS, SIZES, SPACING } from '@/core/constants'
import { safeHref } from '@/shared/sanitize'
import { inSidebar } from '@/shared/columns'
import type { Resume, Section } from '@/core/types'
import { mixWhite, rgbOf } from './color'
import {
  beginContent,
  closeElem,
  discardIfEmpty,
  endContent,
  ensure,
  fillRect,
  newDoc,
  openElem,
} from './doc'
import type { Column, PdfDoc, TextBase } from './doc'
import { PDF_FAMS } from './fonts'
import type { FontSet } from './fonts'
import { drawImageCover, roundRectPath } from './graphics'
import { geometryOf } from './page'
import type { PdfPhoto } from './photo'
import { flowRich } from './rich'
import { drawLine, flowLines, flowText, makeParts, wrapParts } from './text'
import type { Part, Run } from './text'

const STANDARD_LABELS = new Set([
  'email',
  'phone',
  'location',
  'website',
  'linkedin',
  'github',
  'extra',
  '',
])

type SectionOptions = {
  first?: boolean
  plainHeading?: boolean
  headingLevel?: string
}

type Cell = {
  parts: Part[]
  width: number
}

function splitList(raw: string): string[] {
  return raw
    .split(',')
    .map(x => x.trim())
    .filter(Boolean)
}

function totalWidth(parts: Part[]): number {
  return parts.reduce((sum, part) => sum + part.width, 0)
}

export function buildPdfDoc(state: Resume, photo: PdfPhoto | null, fonts: FontSet): PdfDoc {
  const s = state.settings
  const tpl = s.template || 'classic'
  const fams = PDF_FAMS[s.font] || PDF_FAMS.serif
  const em = 11 * (SIZES[s.size] || 1)
  const sp = SPACING[s.spacing] || 1
  const accentHex = s.accent || ACCENTS[0]
  const accent = rgbOf(accentHex)
  const ink = rgbOf('#1A1A1A')
  const muted = rgbOf('#555555')
  const faint = rgbOf('#666666')
  const headingColor = tpl === 'plain' ? ink : accent
  const nameColor = tpl === 'classic' || tpl === 'split' ? accent : ink
  const linkColor = tpl === 'plain' ? ink : accent

  const geo = geometryOf(s)
  const doc = newDoc(fonts, geo)
  const p = state.personal

  function body(size: number, color?: string): TextBase {
    return { fam: fams.body, size, color: color ?? ink, tc: 0 }
  }

  function head(size: number, color?: string): TextBase {
    return { fam: fams.head, size, color: color ?? ink, tc: 0 }
  }

  function styledRich(col: Column, html: string, size: number): void {
    const base = body(size)
    base.linkColor = linkColor
    flowRich(doc, col, html, base, size * 0.35)
  }

  /** Draws one tagged block: opens the element, marks the content, restores the stack. */
  function tagged(col: Column, type: string, attrs: object, draw: () => void): void {
    const elem = openElem(doc, type, attrs)
    beginContent(doc, elem, col.page)
    draw()
    endContent(doc)
    closeElem(doc)
    discardIfEmpty(doc, elem)
  }

  const contacts = p.contacts
    .filter(c => c.value)
    .map(c => {
      const key = c.label.trim().toLowerCase()
      return STANDARD_LABELS.has(key) ? c.value : `${c.label.trim()}: ${c.value}`
    })

  function drawContacts(col: Column, stacked: boolean): void {
    const base = head(em * 0.82, muted)
    const lineHeight = base.size * 1.5

    if (stacked) {
      contacts.forEach(text => {
        tagged(col, 'P', { actual: text }, () => {
          const lines = wrapParts(doc, makeParts(doc, [{ text }], base), col.w)
          flowLines(doc, col, lines, lineHeight, base.size, 0)
        })
      })
      return
    }

    const gap = em * 1.1
    let row: Cell[] = []
    let rowWidth = 0
    let rowText: string[] = []

    function flushRow(): void {
      if (!row.length) return
      const cells = row
      const label = rowText.join(' · ')
      row = []
      rowWidth = 0
      rowText = []
      tagged(col, 'P', { actual: label }, () => {
        ensure(doc, col, lineHeight)
        const page = doc.page(col.page)
        let x = col.x
        cells.forEach(item => {
          drawLine(
            page,
            x,
            col.y,
            lineHeight,
            base.size,
            item.parts,
            'left',
            item.width,
            item.width,
          )
          x += item.width + gap
        })
        col.y -= lineHeight
      })
    }

    contacts.forEach(text => {
      const parts = makeParts(doc, [{ text }], base)
      const width = totalWidth(parts)
      if (row.length && rowWidth + gap + width > col.w) flushRow()
      row.push({ parts, width })
      rowText.push(text)
      rowWidth += (row.length > 1 ? gap : 0) + width
    })
    flushRow()
  }

  const headerCol: Column = { x: geo.ml, w: geo.contentW, y: geo.topY, page: 0 }
  const photoBox = em * 5.5
  const withPhoto = photo && tpl !== 'split'
  if (withPhoto) headerCol.w = geo.contentW - photoBox - em * 1.5

  const headerElem = openElem(doc, 'Sect', { title: 'Header' })
  const nameBase = head(em * 2.1, nameColor)
  const displayName = p.name || 'Your Name'
  const headerTop = headerCol.y

  tagged(headerCol, 'H1', { actual: displayName }, () => {
    const nameLines = wrapParts(
      doc,
      makeParts(doc, [{ text: displayName, bold: true }], nameBase),
      headerCol.w,
    )
    flowLines(doc, headerCol, nameLines, nameBase.size * 1.12, nameBase.size, 0)
  })

  if (p.title) {
    headerCol.y -= em * 0.2
    tagged(headerCol, 'P', { actual: p.title }, () => {
      flowText(doc, headerCol, p.title, body(em * 1.05, rgbOf('#444444')), { leading: 1.3 })
    })
  }
  if (contacts.length && tpl !== 'split') {
    headerCol.y -= em * 0.6
    drawContacts(headerCol, false)
  }
  if (withPhoto && photo) {
    const figure = openElem(doc, 'Figure', { alt: `Photograph of ${displayName}` })
    beginContent(doc, figure, 0)
    drawImageCover(
      doc.page(0),
      photo,
      geo.ml + geo.contentW - photoBox,
      headerTop - photoBox,
      photoBox,
      photoBox,
      false,
    )
    endContent(doc)
    closeElem(doc)
    if (headerCol.page === 0) headerCol.y = Math.min(headerCol.y, headerTop - photoBox)
  }
  closeElem(doc)
  discardIfEmpty(doc, headerElem)

  function drawHeading(col: Column, title: string, ruled: boolean, level: string): void {
    const size = em * 0.78
    const base = head(size, headingColor)
    base.tc = size * 0.13
    const text = (title || ' ').toUpperCase()
    const parts = makeParts(doc, [{ text, bold: true }], base)
    const lines = wrapParts(doc, parts, col.w)
    const lineHeight = size * 1.35
    ensure(doc, col, lineHeight * lines.length + (ruled ? size * 0.6 : 0) + em)

    tagged(col, level, { actual: title || '' }, () => {
      flowLines(doc, col, lines, lineHeight, size, 0)
    })

    if (ruled) {
      col.y -= size * 0.35
      fillRect(doc.page(col.page).ops, col.x, col.y, col.w, 1.5, tpl === 'plain' ? ink : accent)
    }
    col.y -= em * 0.7
  }

  function drawChips(col: Column, items: string[]): void {
    const size = em * 0.82
    const base = head(size, ink)
    const padX = size * 0.7
    const gap = size * 0.55
    const chipH = size * 1.85
    const border = mixWhite(accentHex, 0.45)
    const fill = tpl === 'split' ? '1 1 1' : mixWhite(accentHex, 0.07)
    let row: Cell[] = []
    let rowWidth = 0

    function flushRow(): void {
      if (!row.length) return
      ensure(doc, col, chipH + gap * 0.6)
      const page = doc.page(col.page)
      let x = col.x
      row.forEach(chip => {
        page.ops.push(
          `/Artifact BMC ${fill} rg ${border} RG 0.7 w ${roundRectPath(x, col.y - chipH, chip.width + padX * 2, chipH, chipH / 2)} B EMC`,
        )
        drawLine(page, x + padX, col.y, chipH, size, chip.parts, 'left', chip.width, chip.width)
        x += chip.width + padX * 2 + gap
      })
      col.y -= chipH + gap * 0.6
      row = []
      rowWidth = 0
    }

    items.forEach(text => {
      const parts = makeParts(doc, [{ text }], base)
      const width = totalWidth(parts)
      if (row.length && rowWidth + width + padX * 2 + gap > col.w) flushRow()
      row.push({ parts, width })
      rowWidth += width + padX * 2 + gap
    })
    flushRow()
    col.y += gap * 0.6
  }

  function drawSplitRow(
    col: Column,
    leftRuns: Run[],
    rightText: string,
    leftBase: TextBase,
    rightBase: TextBase,
  ): void {
    const rightParts = rightText ? makeParts(doc, [{ text: rightText }], rightBase) : []
    const rightWidth = totalWidth(rightParts)
    const leftWidth = col.w - (rightWidth ? rightWidth + em * 0.8 : 0)
    const lines = wrapParts(doc, makeParts(doc, leftRuns, leftBase), leftWidth)
    const lineHeight = leftBase.size * 1.35

    lines.forEach((line, i) => {
      ensure(doc, col, lineHeight)
      const page = doc.page(col.page)
      drawLine(
        page,
        col.x,
        col.y,
        lineHeight,
        leftBase.size,
        line.parts,
        'left',
        leftWidth,
        line.width,
      )
      if (i === 0 && rightWidth) {
        drawLine(
          page,
          col.x,
          col.y,
          lineHeight,
          rightBase.size,
          rightParts,
          'right',
          col.w,
          rightWidth,
        )
      }
      col.y -= lineHeight
    })
  }

  function drawSectionBody(col: Column, sec: Section): void {
    if (sec.type === 'summary') {
      styledRich(col, sec.text, em * 0.95)
      return
    }
    if (sec.type === 'skills') {
      const skills = splitList(sec.skills)
      if (!skills.length) return
      if (tpl === 'plain') {
        tagged(col, 'P', { actual: skills.join(', ') }, () => {
          flowText(doc, col, skills.join(', '), body(em * 0.92))
        })
        return
      }
      const list = openElem(doc, 'L', { listNumbering: 'None' })
      openElem(doc, 'LI')
      const inner = openElem(doc, 'LBody', { actual: skills.join(', ') })
      beginContent(doc, inner, col.page)
      drawChips(col, skills)
      endContent(doc)
      closeElem(doc)
      closeElem(doc)
      closeElem(doc)
      discardIfEmpty(doc, list)
      return
    }
    if (sec.type === 'interests') {
      const bits = splitList(sec.skills)
      if (!bits.length) return
      tagged(col, 'P', { actual: bits.join(', ') }, () => {
        flowText(doc, col, bits.join(' · '), body(em * 0.92))
      })
      return
    }
    if (sec.type === 'languages') {
      sec.entries
        .filter(x => x.lang)
        .forEach((entry, i) => {
          if (i) col.y -= em * 0.3
          const label = entry.lang + (entry.level ? ` — ${entry.level}` : '')
          tagged(col, 'P', { actual: label }, () => {
            if (tpl === 'plain') {
              flowText(doc, col, label, body(em * 0.92))
              return
            }
            drawSplitRow(
              col,
              [{ text: entry.lang, bold: true }],
              entry.level,
              body(em * 0.92),
              body(em * 0.83, faint),
            )
          })
        })
      return
    }

    sec.entries.forEach((entry, i) => {
      if (entry.hidden) return
      const dates = [entry.start, entry.end].filter(Boolean).join(' — ')
      const sub = [entry.org, entry.loc].filter(Boolean).join(' · ')
      if (i) col.y -= em * 0.9 * sp
      ensure(doc, col, em * 2.6)

      const item = openElem(doc, 'Sect')
      const role = entry.role || 'Untitled'
      tagged(col, 'H3', { actual: [role, dates].filter(Boolean).join(', ') }, () => {
        drawSplitRow(col, [{ text: role, bold: true }], dates, body(em), body(em * 0.8, faint))
      })
      if (sub) {
        tagged(col, 'P', { actual: sub }, () => {
          const subBase = body(em * 0.92, muted)
          flowLines(
            doc,
            col,
            wrapParts(doc, makeParts(doc, [{ text: sub, italic: true }], subBase), col.w),
            subBase.size * 1.35,
            subBase.size,
            0,
          )
        })
      }
      const href = safeHref(entry.link ?? '')
      if (href) {
        const label = entry.link ?? ''
        tagged(col, 'P', { actual: label }, () => {
          const linkBase = body(em * 0.88, linkColor)
          linkBase.linkColor = linkColor
          flowLines(
            doc,
            col,
            wrapParts(
              doc,
              makeParts(doc, [{ text: label.replace(/^https?:\/\//, ''), href }], linkBase),
              col.w,
            ),
            linkBase.size * 1.35,
            linkBase.size,
            0,
          )
        })
      }
      if (entry.desc) {
        col.y -= em * 0.3
        styledRich(col, entry.desc, em * 0.92)
      }
      closeElem(doc)
      discardIfEmpty(doc, item)
    })
  }

  function drawSection(col: Column, sec: Section, opts: SectionOptions = {}): void {
    if (!opts.first) col.y -= em * 1.6 * sp
    const level = opts.headingLevel ?? 'H2'
    const section = openElem(doc, 'Sect', { title: sec.title })

    if (tpl === 'ledger') {
      const labelW = col.w * 0.26
      ensure(doc, col, em * 3)
      const labelCol: Column = { x: col.x, w: labelW, y: col.y, page: col.page }
      drawHeading(labelCol, sec.title, false, level)
      const bodyCol: Column = {
        x: col.x + labelW + em * 1.4,
        w: col.w - labelW - em * 1.4,
        y: col.y,
        page: col.page,
      }
      drawSectionBody(bodyCol, sec)
      col.y = Math.min(bodyCol.y, labelCol.page === bodyCol.page ? labelCol.y : bodyCol.y)
      col.page = bodyCol.page
      closeElem(doc)
      discardIfEmpty(doc, section)
      return
    }

    drawHeading(col, sec.title, !opts.plainHeading, level)
    drawSectionBody(col, sec)
    closeElem(doc)
    discardIfEmpty(doc, section)
  }

  const visible = state.sections.filter(sec => sec.visible)

  if (tpl === 'ledger') {
    headerCol.y -= em * 1.1 * sp
    fillRect(doc.page(headerCol.page).ops, headerCol.x, headerCol.y, geo.contentW, 2.5, accent)
  }

  if (tpl === 'split') {
    const top = headerCol.y - em * 1.6 * sp
    const sideW = geo.contentW * 0.31
    const padX = em
    const padY = em * 1.1
    const side: Column = {
      x: geo.ml + padX,
      w: sideW - padX * 2,
      y: top - padY,
      page: headerCol.page,
    }
    const sideStartPage = side.page
    const sideStartY = top
    let first = true

    const aside = openElem(doc, 'Sect', { title: 'Sidebar' })
    if (photo) {
      const size = em * 6
      ensure(doc, side, size + em * 1.2)
      const figure = openElem(doc, 'Figure', { alt: `Photograph of ${displayName}` })
      beginContent(doc, figure, side.page)
      drawImageCover(
        doc.page(side.page),
        photo,
        side.x + (side.w - size) / 2,
        side.y - size,
        size,
        size,
        true,
      )
      endContent(doc)
      closeElem(doc)
      side.y -= size + em * 1.2
    }
    if (contacts.length) {
      drawHeading(side, 'Contact', false, 'H2')
      drawContacts(side, true)
      first = false
    }
    visible.filter(inSidebar).forEach(sec => {
      drawSection(side, sec, { first, plainHeading: true })
      first = false
    })
    closeElem(doc)
    discardIfEmpty(doc, aside)

    for (let pi = sideStartPage; pi <= side.page; pi++) {
      const boxTop = pi === sideStartPage ? sideStartY : geo.topY + padY
      const boxBottom = pi === side.page ? side.y - padY : geo.mb - padY
      fillRect(
        doc.page(pi).bg,
        geo.ml,
        boxBottom,
        sideW,
        boxTop - boxBottom,
        mixWhite(accentHex, 0.06),
      )
    }

    const main: Column = {
      x: geo.ml + sideW + em * 2.2,
      w: geo.contentW - sideW - em * 2.2,
      y: top,
      page: headerCol.page,
    }
    let firstMain = true
    visible
      .filter(sec => !inSidebar(sec))
      .forEach(sec => {
        drawSection(main, sec, { first: firstMain })
        firstMain = false
      })
  } else {
    visible.forEach(sec => drawSection(headerCol, sec, {}))
  }

  endContent(doc)
  return doc
}
