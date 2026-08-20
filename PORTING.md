# Porting map

The port from the original single-file app is **complete**. Every function has moved into
`src/`, and the app builds, lints, typechecks, and runs.

> **This document is history.** It records the one-time move from `reference/resume-builder.html` into
> `src/`. The PDF writer has since been rewritten: it embeds subsetted TrueType fonts and
> emits a tagged PDF 1.7 rather than drawing with the base-14 Type1 fonts, so the rows below
> that mention `src/pdf/encoding.ts`, `src/pdf/metrics.ts` or WinAnsi describe modules that
> no longer exist. See [README.md](./README.md) for how the writer works now.

`reference/snapshot.html` is the pristine original this port was built against (kept in
`.prettierignore` so its line numbers stay stable). `reference/resume-builder.html` is the
working original and may have drifted since.

## Verification

> The one-off comparison below has since been replaced by `tests/golden/`, which re-runs the
> same four cases on every `pnpm test`. Byte-identity with the original no longer holds and is
> no longer the goal: the writer now embeds real fonts and a structure tree.

The PDF writer was validated by generating the same resume from both the original and the
port and comparing bytes:

| Template      | Settings exercised                          | Result         |
| ------------- | ------------------------------------------- | -------------- |
| `classic`     | serif / medium / normal                     | byte-identical |
| `split`       | mix fonts / large / relaxed / custom accent | byte-identical |
| `ledger`      | sans / small / compact                      | byte-identical |
| `plain` (ATS) | serif / medium / normal + rich text         | byte-identical |

The `plain` run also covered bold, italic, an external link, and a bullet list. `pdftotext`
extracts the full resume as real text, and the `/URI` link annotation survives — so the
output stays ATS-parseable.

Structural checks then covered the `%PDF-1.4` header, `%%EOF` trailer, `startxref` offset,
A4 MediaBox and the base-14 font references. `tests/golden.test.ts` now asserts the current
shape instead: PDF 1.7, subsetted `Identity-H` CID fonts with `ToUnicode`, a balanced
marked-content stream, and a `ParentTree` entry for every page.

## Where everything lives

| Original (snapshot.html)                                                                                   | Now lives in                                   |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `uid`                                                                                                      | `src/shared/uid.ts`                            |
| `ACCENTS` `FONTS` `SIZES` `SPACING` `SIDEBAR_TYPES` `ENTRY_LABELS` `QUICK_FIELDS` `TEMPLATES`              | `src/core/constants.ts`                        |
| `defaultResume` `blankResume` `migrate` `currentDraft`                                                     | `src/core/state.ts`                            |
| `loadLibrary`                                                                                              | `src/storage/local-draft-store.ts`             |
| `persist`, live `state` handle                                                                             | `src/app/store.ts`                             |
| `el`                                                                                                       | `src/ui/dom/el.ts`                             |
| `icon` `IC` `iconBtn`                                                                                      | `src/ui/dom/icons.ts`                          |
| `RICH_TAGS` `safeHref` `escapeHtml` `looksLikeHtml` `toRichHtml` `sanitizeHtml`                            | `src/shared/sanitize.ts`                       |
| `fieldInput` `setPhotoFromFile` `richField`                                                                | `src/ui/editor/fields.ts`                      |
| `move` `clearDropMarks` `dragGrip` `dropTarget`                                                            | `src/ui/editor/dnd.ts`                         |
| `renderEditor` `personalCard` `sectionCard` `entryToolbar` `entryEditor` `languageEditor` `addSectionCard` | `src/ui/editor/render-editor.ts`               |
| `sectionNode` `renderPreview`                                                                              | `src/ui/preview/render-preview.ts`             |
| `measureFit`                                                                                               | `src/ui/preview/measure-fit.ts`                |
| `switchDraft` `renderLibrary` `showCopied` `copyExportFallback`, backup/import                             | `src/ui/library/render-library.ts`             |
| `renderDrawerState` + template/accent/segment wiring                                                       | `src/ui/drawer/render-drawer-state.ts`         |
| `wireDrawer` `setView`, theme + top-bar wiring                                                             | `src/app/chrome.ts`                            |
| `renderAll`                                                                                                | `src/app/render.ts`                            |
| `PAGE` `TOP_Y` `CONTENT_W`                                                                                 | `src/pdf/page.ts` (now per-page-size geometry) |
| `WIN_EXTRA` `WIN_REVERSE` `winChar` `toWin` `pdfEscape` `latin1Bytes`                                      | removed — superseded by `src/font/`            |
| `FONT_STACKS` `BASE_NAMES` `FONT_ORDER` `PDF_FAMS` `styleIndex` `fontName` `fontWidths` `textWidth`        | `src/pdf/fonts.ts`                             |
| `fmt` `parseHex` `rgbOf` `mixWhite`                                                                        | `src/pdf/color.ts`                             |
| `newDoc` `ensure` `fillRect`                                                                               | `src/pdf/doc.ts`                               |
| `roundRectPath` `circlePath` `drawImageCover`                                                              | `src/pdf/graphics.ts`                          |
| `emitPart` `makePart` `makeParts` `splitLongPart` `wrapParts` `drawLine` `flowLines` `flowText`            | `src/pdf/text.ts`                              |
| `parseRich` `flowRich`                                                                                     | `src/pdf/rich.ts`                              |
| `buildPdfDoc` and its draw helpers                                                                         | `src/pdf/build-doc.ts`                         |
| `serializePdf`                                                                                             | `src/pdf/serialize.ts`                         |
| `loadPhoto` `fileNameFor`                                                                                  | `src/pdf/photo.ts`                             |
| `exportPdf` `setPdfBtnLabel`                                                                               | `src/pdf/export-pdf.ts`                        |

## What changed beyond moving code

- **`Section` is a real discriminated union.** Each variant carries a literal `type`
  (`SkillsSection`, `InterestsSection`, `ExperienceSection`, …), so the compiler narrows
  `section.entries` / `section.skills` / `section.text` per branch. The `hasEntries`,
  `isTagSection`, and `isDetailSection` guards in `src/core/types.ts` cover the grouped cases.
- **Storage sits behind `DraftStore`** (`src/storage/draft-store.ts`). `LocalDraftStore`
  implements it today; a server-backed store can replace it without touching call sites.
- **`src/app/refresh.ts` breaks the import cycle** between the render orchestrator and the leaf
  modules that trigger re-renders from event handlers. `main.ts` installs the refreshers.
- **`byId()` throws on a missing element** rather than returning `null`, so a markup typo
  fails loudly at boot.
- The typing-vs-structural render split from the original is preserved exactly: `oninput`
  handlers call `refreshPreview()` only, so the editor DOM is never rebuilt mid-keystroke and
  contenteditable keeps its cursor. Structural edits call `refreshAll()`.
