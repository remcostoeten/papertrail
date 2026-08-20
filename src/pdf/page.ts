import type { MarginKey, PageSizeKey, Settings } from '@/core/types'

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
  letter: { label: 'US Letter', w: 612, h: 792 },
}

export const MARGINS: Record<MarginKey, Margin> = {
  narrow: { label: 'Narrow', x: 34, y: 32 },
  normal: { label: 'Normal', x: 48.2, y: 45.4 },
  wide: { label: 'Wide', x: 64, y: 60 },
}

export function pageGeometry(size: PageSizeKey, margin: MarginKey): PageGeometry {
  const page = PAGE_SIZES[size] ?? PAGE_SIZES.a4
  const m = MARGINS[margin] ?? MARGINS.normal
  return {
    w: page.w,
    h: page.h,
    ml: m.x,
    mr: m.x,
    mt: m.y,
    mb: m.y,
    topY: page.h - m.y,
    contentW: page.w - m.x * 2,
  }
}

export function geometryOf(settings: Settings): PageGeometry {
  return pageGeometry(settings.pageSize || 'a4', settings.margin || 'normal')
}

/** The default geometry, for callers with no resume in hand. */
export const DEFAULT_GEOMETRY = pageGeometry('a4', 'normal')
