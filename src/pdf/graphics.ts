import { fmt } from './color'
import type { PdfPage } from './doc'
import type { PdfPhoto } from './photo'

/** Bezier circle constant: 4/3 * (sqrt(2) - 1). */
const K = 0.5523

export function roundRectPath(x: number, y: number, w: number, h: number, r: number): string {
    const k = r * K
    return [
        `${fmt(x + r)} ${fmt(y)} m`,
        `${fmt(x + w - r)} ${fmt(y)} l`,
        `${fmt(x + w - r + k)} ${fmt(y)} ${fmt(x + w)} ${fmt(y + r - k)} ${fmt(x + w)} ${fmt(y + r)} c`,
        `${fmt(x + w)} ${fmt(y + h - r)} l`,
        `${fmt(x + w)} ${fmt(y + h - r + k)} ${fmt(x + w - r + k)} ${fmt(y + h)} ${fmt(x + w - r)} ${fmt(y + h)} c`,
        `${fmt(x + r)} ${fmt(y + h)} l`,
        `${fmt(x + r - k)} ${fmt(y + h)} ${fmt(x)} ${fmt(y + h - r + k)} ${fmt(x)} ${fmt(y + h - r)} c`,
        `${fmt(x)} ${fmt(y + r)} l`,
        `${fmt(x)} ${fmt(y + r - k)} ${fmt(x + r - k)} ${fmt(y)} ${fmt(x + r)} ${fmt(y)} c`,
        'h'
    ].join(' ')
}

export function circlePath(cx: number, cy: number, r: number): string {
    const k = r * K
    return [
        `${fmt(cx - r)} ${fmt(cy)} m`,
        `${fmt(cx - r)} ${fmt(cy + k)} ${fmt(cx - k)} ${fmt(cy + r)} ${fmt(cx)} ${fmt(cy + r)} c`,
        `${fmt(cx + k)} ${fmt(cy + r)} ${fmt(cx + r)} ${fmt(cy + k)} ${fmt(cx + r)} ${fmt(cy)} c`,
        `${fmt(cx + r)} ${fmt(cy - k)} ${fmt(cx + k)} ${fmt(cy - r)} ${fmt(cx)} ${fmt(cy - r)} c`,
        `${fmt(cx - k)} ${fmt(cy - r)} ${fmt(cx - r)} ${fmt(cy - k)} ${fmt(cx - r)} ${fmt(cy)} c`,
        'h'
    ].join(' ')
}

export function drawImageCover(
    page: PdfPage,
    photo: PdfPhoto,
    x: number,
    y: number,
    w: number,
    h: number,
    circle: boolean
): void {
    const scale = Math.max(w / photo.w, h / photo.h)
    const dw = photo.w * scale
    const dh = photo.h * scale
    page.ops.push('q')
    page.ops.push(
        circle
            ? circlePath(x + w / 2, y + h / 2, Math.min(w, h) / 2)
            : roundRectPath(x, y, w, h, Math.min(4, w / 6))
    )
    page.ops.push('W n')
    page.ops.push(
        `${fmt(dw)} 0 0 ${fmt(dh)} ${fmt(x - (dw - w) / 2)} ${fmt(y - (dh - h) / 2)} cm /Im0 Do`
    )
    page.ops.push('Q')
}
