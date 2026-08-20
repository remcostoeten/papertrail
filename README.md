# Papertrail

A local-first resume builder. Drafts live in browser storage; **Download PDF** writes a real
vector PDF — tagged for screen readers, with the exact typefaces you designed with embedded
as subsetted fonts. No print dialog, no server, no runtime dependencies in the shipped bundle.

## Commands

| Command             | Does                                                          |
| ------------------- | ------------------------------------------------------------- |
| `pnpm dev`          | Dev server with HMR                                           |
| `pnpm build`        | Typecheck, then production build to `dist/`                   |
| `pnpm build:worker` | Build the app and verify the Cloudflare Worker deployment     |
| `pnpm build:single` | Everything inlined into one portable `dist-single/index.html` |
| `pnpm build:fonts`  | Regenerate `src/assets/fonts/` from the upstream releases     |
| `pnpm build:og`     | Regenerate `public/og.png`, the share-link preview card       |
| `pnpm preview`      | Serve the production build                                    |
| `pnpm typecheck`    | `tsc --noEmit`                                                |
| `pnpm lint`         | ESLint, zero warnings tolerated                               |
| `pnpm format`       | Prettier write                                                |
| `pnpm test`         | Vitest, including the golden-file PDF comparisons             |

CI runs typecheck, lint, format check, tests, and build on every push and pull request.

## Google sign-in and sync

Papertrail stays usable without an account. Signing in with Google synchronizes the existing
draft library to D1; local and cloud drafts are merged by their `updated` timestamp, so a
local guest draft is never discarded merely by signing in.

Deleting a draft writes a tombstone rather than dropping the row, and the server never treats a
draft's absence from an upload as a deletion. Without that, a device that still had the draft
would re-upload it on its next sync and undo the delete.

The Cloudflare Worker in `worker/` serves the built app, runs the Google OAuth callback, stores
server-side sessions in D1, and exposes the authenticated draft API. Create a Google OAuth web
client with `https://your-domain/api/auth/callback` as its authorized redirect URI, then set the
following Worker secrets before deployment:

```sh
wrangler secret put GOOGLE_CLIENT_ID --config worker/wrangler.jsonc
wrangler secret put GOOGLE_CLIENT_SECRET --config worker/wrangler.jsonc
```

Create the D1 database, put its generated ID in `worker/wrangler.jsonc`, set `APP_ORIGIN` to the
deployed app origin, and apply the migration:

```sh
wrangler d1 create papertrail
wrangler d1 migrations apply papertrail --remote --config worker/wrangler.jsonc
pnpm build:worker
```

## Share links

A signed-in user can hand any draft a link at `/s/<token>`, from the **Share** button in the
drafts drawer. The token is 22 random characters and is the whole credential: anyone holding the
link can read the resume and download its PDF, and nobody else can. Pages are served
`noindex, nofollow` and `no-store`.

A link is a **snapshot**, not a live view. Sharing copies the resume as it stands, so later edits
do not change what a recruiter opened last week; **Update to current version** re-snapshots
against the same URL when you do want that. Links do not expire — they are turned off explicitly,
which avoids the failure where a link mailed last month quietly stops working. The drawer shows
how often each link was opened and when it was last read.

The viewer is a second entry point (`share.html` → `src/share.ts`) that reuses `renderPreview`
and `renderPdf` without loading the editor or the draft store.

A pasted link previews as the draft's name, the person and title from the snapshot, and a fixed
card (`public/og.png`): the Worker rewrites the page's `<title>` and appends the Open Graph and
Twitter tags per share. The image is deliberately generic — the page is unguessable and
`noindex`, and rendering the actual resume into a preview image would put a fetchable picture of
someone's CV behind the same token. Regenerate the card with `pnpm build:og` (headless Chrome,
typeset in the same vendored faces as the sheet).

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
  font/            TrueType parser, subsetter, WOFF reader
  shared/          uid, noop, HTML sanitizer, column rules
  storage/         DraftStore interface, localStorage, account sync, share API
  assets/fonts/    the vendored subsetted faces, checked in
  styles/          CSS, one file per concern
worker/            Cloudflare Worker + D1 schema for account sync and share links
```

## Fonts

The four typeface options are self-hosted, not fetched from a CDN. `src/font/` holds a
TrueType parser and subsetter written for this project; `scripts/build-fonts.mjs` uses them
to cut each upstream face down to the code points a resume needs and wraps the result in a
WOFF container. Those files — 16 faces, about 460 KB in total — are what `@font-face` loads
for the on-screen sheet **and** what the PDF writer parses and embeds. One artefact feeds
both paths, so the preview and the exported file cannot drift apart.

Regenerate them with `pnpm build:fonts`, which downloads the upstream release archives into
a gitignored `.font-cache/` and rewrites `src/assets/fonts/`.

Coverage is Latin: ASCII, Latin-1, Latin Extended-A and B, common punctuation, currency and
a handful of symbols. Anything outside that has no glyph, and the preview says so before you
export rather than leaving blanks in the PDF.

Fonts are used under the SIL Open Font License: Source Serif 4 and Source Sans 3 (Adobe),
Public Sans (USWDS), Fraunces (Undercase Type). The license texts and per-family copyright
notices live in [`src/assets/fonts/licenses/`](./src/assets/fonts/licenses/NOTICE.md), and
each subsetted face carries its own copyright, license and license URL in its `name` table,
so the notice travels with the file wherever it is copied.

One caveat worth knowing: Source Serif 4 and Source Sans 3 carry the Reserved Font Name
"Source", and OFL 1.1 §3 bars a Modified Version — which a subset is — from using one. The
faces here keep their upstream family names, the usual convention for subsetting but not
what a strict reading allows. Renaming those two families resolves it.

## PDF

`src/pdf/` is a self-contained PDF 1.7 writer.

- **Text** is drawn with `Identity-H` composite fonts over subsetted `FontFile2` programs,
  so glyphs render exactly as designed. Line breaking uses the same `hmtx` advance widths
  the reader will use, so measurement here and rendering there always agree. The preview
  turns kerning and ligatures off for the same reason.
- **Extraction** works because every font carries a `ToUnicode` CMap — the text stays
  selectable, searchable, and parseable by applicant tracking systems.
- **Accessibility**: the output is a tagged PDF. Content is wrapped in marked-content
  sequences tied to a structure tree of `H1`/`H2`/`H3`, `P`, `L`/`LI`/`LBody`, `Figure` and
  `Link` elements; an element that flows across a page break owns one marked-content run per
  page. Decoration is marked `/Artifact` so readers skip it. The catalogue carries `/Lang`,
  `/MarkInfo`, XMP metadata and `/DisplayDocTitle`, the photo gets alt text, and link
  annotations are reachable from the tag tree through `OBJR` references.
- **Geometry** comes from the chosen page size (A4 or US Letter) and margin width.

The XMP packet declares `pdfuaid:part 1`. The writer implements what PDF/UA-1 asks for —
tagged content, artifacted decoration, embedded fonts with `ToUnicode`, a document title with
`/DisplayDocTitle`, non-skipping heading levels, `/Tabs /S`, and tagged annotations — but the
output has not been through a formal conformance checker such as veraPDF. Treat the claim as
the author's intent, and validate before relying on it in a compliance context.

`tests/golden/` holds a reference PDF per template. `pnpm test` rebuilds each one and
compares bytes, so any change to layout, metrics, or serialization has to be deliberate.
After an intentional change, review the diff and re-record with `pnpm test:update-golden`.

## Editing

Sections are drag-reorderable and each one can be duplicated, hidden, or pinned to either
column of the two-column template. Entries carry an optional link and can be hidden
individually — useful for tailoring one draft per application without losing the material.
Undo and redo cover the whole resume and coalesce rapid typing into single steps.

| Shortcut               | Does          |
| ---------------------- | ------------- |
| `Ctrl`/`Cmd` + `Z`     | Undo          |
| `Ctrl`/`Cmd` + `⇧` `Z` | Redo          |
| `Ctrl`/`Cmd` + `S`     | Download PDF  |
| `Ctrl`/`Cmd` + `K`     | Customize     |
| `Ctrl`/`Cmd` + `B`     | Drafts        |
| `?`                    | Shortcut list |
| `Esc`                  | Close panels  |

The page counter under the preview is not an estimate: it lays the resume out with the real
PDF engine, debounced, and reports the page count the exported file will have.

## Tests

| File                     | Covers                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| `tests/font.test.ts`     | The TrueType parser, subsetter and WOFF reader, plus the shipped faces |
| `tests/sanitize.test.ts` | The rich-text sanitizer and URL scheme filter                          |
| `tests/doc.test.ts`      | PDF object graph and page geometry                                     |
| `tests/color.test.ts`    | Colour parsing and mixing                                              |
| `tests/golden.test.ts`   | Byte comparison against a reference PDF per template                   |
| `tests/app.test.ts`      | A real boot of the UI against `index.html` under jsdom                 |

The font tests run against the checked-in `.woff` files rather than a fixture, so a bad
`pnpm build:fonts` run fails here rather than silently shipping.

## License

Papertrail is MIT licensed — see [LICENSE](./LICENSE). The vendored fonts are not covered by
it; see [the font notices](./src/assets/fonts/licenses/NOTICE.md).
