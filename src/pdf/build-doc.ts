import type { Resume } from '@/types'
import type { PdfDoc } from './doc'
import type { PdfPhoto } from './photo'

/**
 * Ports `buildPdfDoc` and its layout helpers (drawContacts, drawHeading, drawChips,
 * drawSplitRow, drawSectionBody, drawSection) plus the text/rich flow primitives
 * (makeParts, wrapParts, drawLine, flowLines, flowText, parseRich, flowRich)
 * and graphics (roundRectPath, circlePath, drawImageCover)
 * — snapshot.html lines 1815-2299.
 */
export function buildPdfDoc(_state: Resume, _photo: PdfPhoto | null): PdfDoc {
  throw new Error('buildPdfDoc: not ported yet (snapshot.html 1815-2299)')
}
