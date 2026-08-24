import type { MarginKey, MarginValue, PageSizeKey, Settings } from '@/core/types'

export type PageSize = {
    label: string
    w: number
    h: number
}

export type Margin = {
    label: string
    x: number
    y: number
}

export type PageGeometry = {
    w: number
    h: number
    ml: number
    mr: number
    mt: number
    mb: number
    /** Baseline the first line of a page starts from. */
    topY: number
    contentW: number
}

/** Page sizes in PostScript points, the unit PDF user space is defined in. */
export const PAGE_SIZES: Record<PageSizeKey, PageSize> = {
    a4: { label: 'A4', w: 595.28, h: 841.89 },
    letter: { label: 'US Letter', w: 612, h: 792 }
}

export const MARGINS: Record<MarginKey, Margin> = {
    narrow: { label: 'Narrow', x: 34, y: 32 },
    normal: { label: 'Normal', x: 48.2, y: 45.4 },
    wide: { label: 'Wide', x: 64, y: 60 }
}

const PT_PER_MM = 72 / 25.4

/** Vertical margins run slightly tighter than horizontal ones, as in the presets. */
const MARGIN_Y_RATIO = MARGINS.normal.y / MARGINS.normal.x

/** How far a custom margin may be nudged, in millimetres. */
export const MARGIN_MM_RANGE = { min: 8, max: 36 }

function clampMm(mm: number): number {
    return Math.min(MARGIN_MM_RANGE.max, Math.max(MARGIN_MM_RANGE.min, mm))
}

/**
 * Resolves a stored margin — preset name or custom point value — to a
 * horizontal/vertical pair in PostScript points.
 */
export function marginBox(margin: MarginValue): Margin {
    if (typeof margin === 'number' && Number.isFinite(margin)) {
        const x = clampMm(margin / PT_PER_MM) * PT_PER_MM
        return { label: 'Custom', x, y: x * MARGIN_Y_RATIO }
    }
    return MARGINS[margin as MarginKey] ?? MARGINS.normal
}

/** The horizontal margin of a stored value, in whole millimetres. */
export function marginMm(margin: MarginValue): number {
    return Math.round(marginBox(margin).x / PT_PER_MM)
}

/** Converts a millimetre margin to the points a custom margin is stored in. */
export function marginFromMm(mm: number): number {
    return clampMm(mm) * PT_PER_MM
}

export function pageGeometry(size: PageSizeKey, margin: MarginValue): PageGeometry {
    const page = PAGE_SIZES[size] ?? PAGE_SIZES.a4
    const m = marginBox(margin)
    return {
        w: page.w,
        h: page.h,
        ml: m.x,
        mr: m.x,
        mt: m.y,
        mb: m.y,
        topY: page.h - m.y,
        contentW: page.w - m.x * 2
    }
}

export function geometryOf(settings: Settings): PageGeometry {
    return pageGeometry(settings.pageSize || 'a4', settings.margin || 'normal')
}

/** The default geometry, for callers with no resume in hand. */
export const DEFAULT_GEOMETRY = pageGeometry('a4', 'normal')
