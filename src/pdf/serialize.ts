import type { PdfDoc } from './doc'
import type { PdfPhoto } from './photo'

/** Ports `serializePdf` — snapshot.html lines 2300-2364. Emits the PDF 1.4 byte string. */
export function serializePdf(_doc: PdfDoc, _photo: PdfPhoto | null, _title: string): string {
  throw new Error('serializePdf: not ported yet (snapshot.html 2300-2364)')
}
