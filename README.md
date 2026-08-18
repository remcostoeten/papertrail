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
| `pnpm test`         | Vitest, including the golden-file PDF comparisons             |

CI runs typecheck, lint, format check, tests, and build on every push and pull request.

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
emits an explicit `/Widths` array taken from the Adobe AFM metrics in `src/pdf/afm-widths.ts`,
so line breaking here and glyph advance in the reader always agree — on every machine,
regardless of which fonts happen to be installed. Regenerate those tables with
`python3 scripts/generate-afm-widths.py`.

`tests/golden/` holds a reference PDF per template. `pnpm test` rebuilds each one and compares
bytes, so any change to layout, metrics, or serialization has to be deliberate. After an
intentional change, review the diff and re-record with `pnpm test:update-golden`.

Consequence worth knowing: the PDF renders in Times/Helvetica regardless of the typeface
picked in the UI. The on-screen sheet uses the Google Fonts families; the PDF does not embed
them. Embedding would mean shipping subsetted font programs and writing a TrueType subsetter.

## Porting status

Complete. Every function from the original single-file `resume-builder.html` now lives in
`src/`. The PDF writer was verified against the original by generating the same resume from
both and comparing bytes — identical across all four templates. See
[PORTING.md](./PORTING.md) for the full map and verification detail.
