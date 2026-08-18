# Papertrail

A local-first resume builder. Drafts live in browser storage; **Download PDF** writes a real
vector PDF with selectable, ATS-parseable text — no print dialog, no server, no dependencies
in the shipped bundle.

## Commands

| Command             | Does                                                          |
| ------------------- | ------------------------------------------------------------- |
| `pnpm dev`          | Dev server with HMR                                           |
| `pnpm build`        | Typecheck, then production build to `dist/`                   |
| `pnpm build:single` | Everything inlined into one portable `dist-single/index.html` |
| `pnpm preview`      | Serve the production build                                    |
| `pnpm typecheck`    | `tsc --noEmit`                                                |
| `pnpm lint`         | ESLint, zero warnings tolerated                               |
| `pnpm format`       | Prettier write                                                |

## Layout

```
src/
  main.ts        bootstrap
  app.ts         live resume state + persistence
  state.ts       defaults, blank, schema migration
  types.ts       discriminated unions + narrowing guards
  constants.ts   accents, fonts, sizes, templates
  chrome.ts      top bar, drawers, view tabs
  render.ts      render orchestrator
  dom/           el() builder, icons
  shared/        uid, noop, HTML sanitizer
  storage/       DraftStore interface + localStorage implementation
  editor/        left pane
  preview/       on-screen sheet
  library/       drafts drawer
  drawer/        appearance drawer
  pdf/           the PDF writer
  styles/        CSS, one file per concern
```

## PDF

`src/pdf/` is a self-contained PDF 1.4 writer. It draws with the base-14 Type1 fonts and
emits an explicit `/Widths` array measured from metric-compatible local fonts, so line
breaking here and glyph advance in the reader always agree.

Consequence worth knowing: the PDF renders in Times/Helvetica regardless of the typeface
picked in the UI. The on-screen sheet uses the Google Fonts families; the PDF does not embed
them. Embedding would mean shipping subsetted font programs and writing a TrueType subsetter.

## Porting status

This project is a partially completed port of `resume-builder.html`. See
[PORTING.md](./PORTING.md) for what has moved and what has not. Unported functions throw with
their source line range in the message.
