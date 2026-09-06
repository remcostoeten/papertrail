# Architecture

What Papertrail is made of. The user-facing behaviour is in [FEATURES.md](FEATURES.md);
running your own copy is in [deployment.md](deployment.md).

## Stack

| Layer   | What it is                                                                      |
| ------- | ------------------------------------------------------------------------------- |
| UI      | TypeScript straight against the DOM. No framework, no virtual DOM, no JSX.      |
| Build   | Vite, preceded by `tsc --noEmit`. One runtime dependency, loaded on demand.     |
| PDF     | A PDF 1.7 writer written for this project, in `src/pdf/`.                       |
| Fonts   | A TrueType parser and subsetter written for this project, in `src/font/`.       |
| Storage | `localStorage` behind a `DraftStore` seam, then Cloudflare D1 once you sign in. |
| Auth    | Google and GitHub OAuth or a mailed link, with server-side sessions in D1.      |
| Backend | One Cloudflare Worker, plain `URL` pathname routing, no server framework.       |
| Tests   | Vitest, including byte-for-byte golden PDF comparisons.                         |

## Commands

| Command                   | Does                                                          |
| ------------------------- | ------------------------------------------------------------- |
| `pnpm dev`                | Dev server with HMR on port 5173 (strict)                     |
| `pnpm build`              | Typecheck, then production build to `dist/`                   |
| `pnpm build:worker`       | Build the app and verify the Cloudflare Worker deployment     |
| `pnpm build:single`       | Everything inlined into one portable `dist-single/index.html` |
| `pnpm build:fonts`        | Regenerate `src/assets/fonts/` from the upstream releases     |
| `pnpm build:og`           | Regenerate the social card and maskable app icon              |
| `pnpm build:shots`        | Regenerate the screenshots and GIFs in `docs/media/`          |
| `pnpm preview`            | Serve the production build                                    |
| `pnpm typecheck`          | `tsc --noEmit`                                                |
| `pnpm typecheck:worker`   | Worker typecheck (separate tsconfig; run both)                |
| `pnpm lint`               | oxlint, zero warnings tolerated                               |
| `pnpm format`             | oxfmt write                                                   |
| `pnpm test`               | Vitest, including the golden-file PDF comparisons             |
| `pnpm test:worker`        | Worker suite via `@cloudflare/vitest-pool-workers`            |
| `pnpm test:update-golden` | Re-record `tests/golden/*.pdf` after an intentional change    |

CI runs typecheck (app and Worker), lint, format check, tests (app and Worker), and build on every
push and pull request.

## Layout

```
src/
  main.ts          bootstrap
  share.ts         bootstrap for the read-only /s/<token> viewer
  core/            the domain model, no DOM anywhere
    types.ts       discriminated unions + narrowing guards
    constants.ts   accents, fonts, sizes, templates
    state.ts       defaults, blank, schema migration
    merge.ts       library merge + deletion tombstones
    history.ts     undo/redo over resume snapshots
  app/             application wiring
    store.ts       live resume state + persistence
    render.ts      render orchestrator
    refresh.ts     indirection that breaks the render import cycle
    chrome.ts      top bar, drawers, view tabs, keyboard shortcuts
  ui/              the DOM surfaces
    dom/           el() builder, icons
    editor/        left pane
    preview/       on-screen sheet + page-fit measurement
    library/       drafts drawer
    drawer/        appearance drawer
  pdf/             the PDF writer
  import/          .docx and .pdf readers, mapped onto a resume
  interchange/     .docx and JSON Resume writers
  font/            TrueType parser, subsetter, WOFF reader
  shared/          uid, noop, HTML sanitizer, column rules
  storage/         DraftStore interface, localStorage, account sync, share API
  assets/fonts/    the vendored subsetted faces, checked in
  styles/          CSS, one file per concern
worker/            Cloudflare Worker + D1 schema for account sync and share links
```

## PDF

`src/pdf/` is a self-contained PDF 1.7 writer.

- **Text** is drawn with `Identity-H` composite fonts over subsetted `FontFile2` programs,
  so glyphs render exactly as designed. Line breaking uses the same `hmtx` advance widths
  the reader will use, so measurement here and rendering there always agree. The preview
  turns kerning and ligatures off for the same reason.
- **Extraction** works because every font carries a `ToUnicode` CMap, so the text stays
  selectable, searchable, and parseable by applicant tracking systems.
- **Accessibility**: the output is a tagged PDF. Content is wrapped in marked-content
  sequences tied to a structure tree of `H1`/`H2`/`H3`, `P`, `L`/`LI`/`LBody`, `Figure` and
  `Link` elements; an element that flows across a page break owns one marked-content run per
  page. Decoration is marked `/Artifact` so readers skip it. The catalogue carries `/Lang`,
  `/MarkInfo`, XMP metadata and `/DisplayDocTitle`, the photo gets alt text, and link
  annotations are reachable from the tag tree through `OBJR` references.
- **Geometry** comes from the chosen page size (A4 or US Letter) and margin width.

The XMP packet declares `pdfuaid:part 1`. The writer implements what PDF/UA-1 asks for: tagged
content, artifacted decoration, embedded fonts with `ToUnicode`, a document title with
`/DisplayDocTitle`, non-skipping heading levels, `/Tabs /S`, and tagged annotations. The output
passes veraPDF 1.30.2's PDF/UA-1 profile across the golden suite and a 17-document real-world
résumé corpus. The [validation record](resume-output-validation.md) covers the corpus,
screen-reader smoke test and remaining limits.

`tests/golden/` holds a reference PDF per template. `pnpm test` rebuilds each one and
compares bytes, so any change to layout, metrics, or serialization has to be deliberate.
After an intentional change, review the diff and re-record with `pnpm test:update-golden`.

## Fonts

The four typeface options are self-hosted, not fetched from a CDN. `src/font/` holds a
TrueType parser and subsetter written for this project; `scripts/build-fonts.mjs` uses them
to cut each upstream face down to the code points a resume needs and wraps the result in a
WOFF container. Those files, 16 faces and about 460 KB in total, are what `@font-face` loads
for the on-screen sheet **and** what the PDF writer parses and embeds. One artefact feeds
both paths, so the preview and the exported file cannot drift apart.

Regenerate them with `pnpm build:fonts`, which downloads the upstream release archives into
a gitignored `.font-cache/` and rewrites `src/assets/fonts/`.

Coverage is Latin: ASCII, Latin-1, Latin Extended-A and B, common punctuation, currency and
a handful of symbols. Anything outside that has no glyph, and the preview says so before you
export rather than leaving blanks in the PDF.

Fonts are used under the SIL Open Font License: Source Serif 4 and Source Sans 3 (Adobe),
Public Sans (USWDS), Fraunces (Undercase Type). The license texts and per-family copyright
notices live in [`src/assets/fonts/licenses/`](../src/assets/fonts/licenses/NOTICE.md), and
each subsetted face carries its own copyright, license and license URL in its `name` table,
so the notice travels with the file wherever it is copied.

One caveat worth knowing: Source Serif 4 and Source Sans 3 carry the Reserved Font Name
"Source", and OFL 1.1 §3 bars a Modified Version, which a subset is, from using one. The
faces here keep their upstream family names, the usual convention for subsetting but not
what a strict reading allows. Renaming those two families resolves it.

## Tests

| File                       | Covers                                                                 |
| -------------------------- | ---------------------------------------------------------------------- |
| `tests/font.test.ts`       | The TrueType parser, subsetter and WOFF reader, plus the shipped faces |
| `tests/sanitize.test.ts`   | The rich-text sanitizer and URL scheme filter                          |
| `tests/doc.test.ts`        | PDF object graph and page geometry                                     |
| `tests/color.test.ts`      | Colour parsing and mixing                                              |
| `tests/golden.test.ts`     | Byte comparison against a reference PDF per template                   |
| `tests/app.test.ts`        | A real boot of the UI against `app.html` under jsdom                   |
| `tests/pdf-import.test.ts` | The PDF reader, including a round trip through our own PDF writer      |

The font tests run against the checked-in `.woff` files rather than a fixture, so a bad
`pnpm build:fonts` run fails here rather than silently shipping.
