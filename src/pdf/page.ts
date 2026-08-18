/** A4 in PostScript points, with the sheet margins the layout flows inside. */
export const PAGE = {
  w: 595.28,
  h: 841.89,
  ml: 48.2,
  mr: 48.2,
  mt: 45.4,
  mb: 45.4,
} as const

export const TOP_Y = PAGE.h - PAGE.mt
export const CONTENT_W = PAGE.w - PAGE.ml - PAGE.mr
