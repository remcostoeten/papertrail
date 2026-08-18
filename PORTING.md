# Porting map

`resume-builder.html` is the original single-file app and stays in the repo as the
reference. A byte-identical copy of the version this map was built against is at
`reference/snapshot.html` — **all line numbers below refer to that snapshot**, not to
`resume-builder.html`, which is still being edited.

Run `pnpm dev` and port one row at a time. Every unported function throws with its own
source range in the message, so the browser console tells you exactly what to move next.

## Done

| Original (snapshot.html)                                                                            | Now lives in                       |
| --------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `uid`                                                                                               | `src/shared/uid.ts`                |
| `ACCENTS` `FONTS` `SIZES` `SPACING` `SIDEBAR_TYPES` `ENTRY_LABELS` `QUICK_FIELDS` `TEMPLATES`       | `src/constants.ts`                 |
| `defaultResume` `blankResume` `migrate` `currentDraft`                                              | `src/state.ts`                     |
| `loadLibrary`                                                                                       | `src/storage/local-draft-store.ts` |
| `persist`, live `state` handle                                                                      | `src/app.ts`                       |
| `el`                                                                                                | `src/dom/el.ts`                    |
| `icon` `IC` `iconBtn`                                                                               | `src/dom/icons.ts`                 |
| `RICH_TAGS` `safeHref` `escapeHtml` `looksLikeHtml` `toRichHtml` `sanitizeHtml`                     | `src/shared/sanitize.ts`           |
| `measureFit`                                                                                        | `src/preview/measure-fit.ts`       |
| `wireDrawer` `setView`, theme + top-bar wiring                                                      | `src/chrome.ts`                    |
| `PAGE` `TOP_Y` `CONTENT_W`                                                                          | `src/pdf/page.ts`                  |
| `WIN_EXTRA` `WIN_REVERSE` `winChar` `toWin` `pdfEscape` `latin1Bytes`                               | `src/pdf/encoding.ts`              |
| `FONT_STACKS` `BASE_NAMES` `FONT_ORDER` `PDF_FAMS` `styleIndex` `fontName` `fontWidths` `textWidth` | `src/pdf/metrics.ts`               |
| `fmt` `parseHex` `rgbOf` `mixWhite`                                                                 | `src/pdf/color.ts`                 |
| `newDoc` `ensure` `fillRect`                                                                        | `src/pdf/doc.ts`                   |
| `loadPhoto` `fileNameFor`                                                                           | `src/pdf/photo.ts`                 |
| `exportPdf` `setPdfBtnLabel`                                                                        | `src/pdf/export-pdf.ts`            |

## Remaining

| Original (snapshot.html)                                                                                   | Lines     | Target                              |
| ---------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------- |
| `fieldInput` `setPhotoFromFile` `richField` (`cmd`, `applyLink`)                                           | 771–951   | `src/editor/fields.ts` (new)        |
| `move` `clearDropMarks` `dragGrip` `dropTarget`                                                            | 952–1030  | `src/editor/dnd.ts` (new)           |
| `renderEditor` `personalCard` `sectionCard` `entryToolbar` `entryEditor` `languageEditor` `addSectionCard` | 1031–1290 | `src/editor/render-editor.ts`       |
| `sectionNode` `renderPreview`                                                                              | 1312–1433 | `src/preview/render-preview.ts`     |
| `switchDraft` `renderLibrary` `showCopied` `copyExportFallback`                                            | 1434–1580 | `src/library/render-library.ts`     |
| `renderDrawerState` + template/accent/segment wiring                                                       | 1581–1676 | `src/drawer/render-drawer-state.ts` |
| `roundRectPath` `circlePath` `drawImageCover`                                                              | 1815–1850 | `src/pdf/graphics.ts` (new)         |
| `emitPart` `makePart` `makeParts` `splitLongPart` `wrapParts` `drawLine` `flowLines` `flowText`            | 1851–1957 | `src/pdf/text.ts` (new)             |
| `parseRich` `flowRich`                                                                                     | 1958–2031 | `src/pdf/rich.ts` (new)             |
| `buildPdfDoc` and its inner draw helpers                                                                   | 2032–2299 | `src/pdf/build-doc.ts`              |
| `serializePdf`                                                                                             | 2300–2364 | `src/pdf/serialize.ts`              |

## Conventions to apply while porting

- `var` → `const`/`let`; standalone functions stay `function` declarations, callbacks become arrows.
- Replace `document.getElementById(x)` with `byId(x)` from `src/dom/el.ts` — it throws on a missing id instead of returning `null`.
- Replace `sec.type === 'x' || sec.type === 'y'` shape checks with the `hasEntries` / `isTagSection` / `isDetailSection` guards in `src/types.ts`; they narrow the union so the compiler checks the branch.
- Read state via `getState()` from `src/app.ts` rather than closing over a module-level binding — `switchDraft` reassigns it.
- All storage goes through the `DraftStore` interface, never `localStorage` directly.
- Empty `catch` blocks call `noop()` from `src/shared/noop.ts`.
