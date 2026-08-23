<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/wordmark.png" />
  <img src="src/assets/brand/wordmark-light.png" alt="Papertrail" width="360" />
</picture>

# Papertrail

A local-first resume builder written in native TypeScript. There is no React, no Vue, no Svelte,
no UI framework of any kind: the interface is built from a single `el()` DOM helper, and the
shipped bundle carries zero runtime dependencies. Drafts live in browser storage, and **Download
PDF** writes a real vector PDF, tagged for screen readers, with the exact typefaces you designed
with embedded as subsetted fonts. No print dialog and no server round trip.

Sign in with Google or GitHub and the same library syncs to Cloudflare D1, merged by timestamp so
a guest draft is never lost by signing in. Any draft can also become a read-only link at
`/s/<token>` that a recruiter opens without an account, with its own anonymous view and download
log.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/editor-dark.png" />
  <img src="docs/media/editor-light.png" alt="The Papertrail editor: a section list, a form pane, and the live resume sheet beside them" />
</picture>

The sheet on the right is not a preview you edit elsewhere. Double-click any value on it and you
are typing into the resume, with the page counter underneath reporting what the exported PDF will
actually be.

![Double-clicking a job title on the sheet and typing a new one, with the resume reflowing live](docs/media/inline-edit.gif)

## Stack

| Layer   | What it is                                                                      |
| ------- | ------------------------------------------------------------------------------- |
| UI      | TypeScript straight against the DOM. No framework, no virtual DOM, no JSX.      |
| Build   | Vite, preceded by `tsc --noEmit`. The bundle has no runtime dependencies.       |
| PDF     | A PDF 1.7 writer written for this project, in `src/pdf/`.                       |
| Fonts   | A TrueType parser and subsetter written for this project, in `src/font/`.       |
| Storage | `localStorage` behind a `DraftStore` seam, then Cloudflare D1 once you sign in. |
| Auth    | Google and GitHub OAuth, with server-side sessions in D1.                       |
| Backend | One Cloudflare Worker, plain `URL` pathname routing, no server framework.       |
| Tests   | Vitest, including byte-for-byte golden PDF comparisons.                         |

## Commands

| Command             | Does                                                          |
| ------------------- | ------------------------------------------------------------- |
| `pnpm dev`          | Dev server with HMR                                           |
| `pnpm build`        | Typecheck, then production build to `dist/`                   |
| `pnpm build:worker` | Build the app and verify the Cloudflare Worker deployment     |
| `pnpm build:single` | Everything inlined into one portable `dist-single/index.html` |
| `pnpm build:fonts`  | Regenerate `src/assets/fonts/` from the upstream releases     |
| `pnpm build:og`     | Regenerate the social card and maskable app icon              |
| `pnpm build:shots`  | Regenerate the screenshots and GIFs in `docs/media/`          |
| `pnpm preview`      | Serve the production build                                    |
| `pnpm typecheck`    | `tsc --noEmit`                                                |
| `pnpm lint`         | ESLint, zero warnings tolerated                               |
| `pnpm format`       | Prettier write                                                |
| `pnpm test`         | Vitest, including the golden-file PDF comparisons             |

CI runs typecheck, lint, format check, tests, and build on every push and pull request.

## The draft library

![The drafts drawer: five resume cards in a grid, each with edit, duplicate, tailor and delete actions, filtered by application stage](docs/media/drafts.png)

Every resume is a draft in a library, and every keystroke is saved as you make it. There is no
save button, and nothing to lose by closing the tab. Drafts can be filtered by application stage
and sorted by when you last touched them, and each card renders its own thumbnail, so you pick the
right variant by looking at it rather than by reading names.

![Opening the drafts drawer, switching between grid and list, and opening a different resume](docs/media/library.gif)

## Sign-in and sync

Papertrail stays usable without an account. Signing in synchronizes the existing draft library
to D1; local and cloud drafts are merged by their `updated` timestamp, so a local guest draft is
never discarded merely by signing in.

Deleting a draft writes a tombstone rather than dropping the row, and the server never treats a
draft's absence from an upload as a deletion. Without that, a device that still had the draft
would re-upload it on its next sync and undo the delete.

## History and recovery

Papertrail keeps up to 30 persistent checkpoints per draft. The first edit after opening a draft
captures its previous state, then automatic checkpoints are spaced five minutes apart; named
checkpoints can be saved from **Drafts → History & recovery**. Restoring one first saves the current
state as **Before restore**, so a restore can itself be undone later. When two devices edit the same
draft, last-write-wins still decides the current copy, but the other device's copy is retained as a
checkpoint instead of being discarded.

Deleted drafts retain their content inside the existing 90-day sync tombstone and can be recovered
from the same panel. **Download backup** writes the whole library (drafts, checkpoints, and trash),
and restoring that file deliberately replaces the current library while writing newer timestamps
and deletion records, so the restored state also wins on the next account sync.

**Google and GitHub** both sign you in. An account is a row in `users`; each provider is a row in
`identities` pointing at it, so the same person reaches the same library either way. A provider
that is new to an account links onto the account already holding that email address. That is safe
only because every provider here reports an address it verified itself (Google's `email_verified`,
GitHub's `/user/emails`). An identity that already exists keeps the account it was first attached
to even if the provider later reports a different email, so nobody can take an account over by
moving their address to it. Only providers with credentials configured are offered, and the
sign-in menu is what the app builds from `/api/auth/providers`.

The Cloudflare Worker in `worker/` serves the built app, runs the OAuth callbacks, stores
server-side sessions in D1, and exposes the authenticated draft API. Create the OAuth clients with
these redirect URIs. Google's predates the second provider, which is why the paths differ:

| Provider | Redirect URI                                   |
| -------- | ---------------------------------------------- |
| Google   | `https://your-domain/api/auth/callback`        |
| GitHub   | `https://your-domain/api/auth/callback/github` |

Then set the Worker secrets before deployment. A GitHub OAuth app allows a single callback URL,
so local development needs a second app pointing at `http://localhost:5173`, with its credentials
in `worker/.dev.vars`:

```sh
wrangler secret put GOOGLE_CLIENT_ID --config worker/wrangler.jsonc
wrangler secret put GOOGLE_CLIENT_SECRET --config worker/wrangler.jsonc
wrangler secret put GITHUB_CLIENT_ID --config worker/wrangler.jsonc
wrangler secret put GITHUB_CLIENT_SECRET --config worker/wrangler.jsonc
```

Create the D1 database, put its generated ID in `worker/wrangler.jsonc`, set `APP_ORIGIN` to the
deployed app origin, and apply the migration:

```sh
wrangler d1 create papertrail
wrangler d1 migrations apply papertrail --remote --config worker/wrangler.jsonc
pnpm build:worker
```

## Share links

![The read-only share viewer: the person's name and clickable contacts above the resume sheet, with zoom, print, download and "Open a copy in Papertrail" in the bar](docs/media/share.png)

A signed-in user can hand any draft a link at `/s/<token>`, from the **Share** button in the
drafts drawer. The token is 22 random characters and is the whole credential: anyone holding the
link can read the resume and download its PDF, and nobody else can. Pages are served
`noindex, nofollow` and `no-store`.

A link is a **snapshot**, not a live view. Sharing copies the resume as it stands, so later edits
do not change what a recruiter opened last week; **Update to current version** re-snapshots
against the same URL when you do want that. Links do not expire; they are turned off explicitly,
which avoids the failure where a link mailed last month quietly stops working. The drawer shows
how often each link was opened and when it was last read.

**Activity.** Behind that counter, each link keeps a log of its last 200 events (opens, PDF
downloads, copies and prints), reachable from the chart button in the drafts drawer, which
shows a fortnight of opens and the most recent events. The log is anonymous by construction:
the Worker stores a timestamp, the kind of event, the country Cloudflare reports and the bare
host a reader arrived from, and never an IP address, user agent or anything identifying. Opens
are recorded server-side; the other three are reported by the viewer over `POST
/api/shared/:token/event`, which is same-origin and rate-limited.

The viewer is a second entry point (`share.html` → `src/share.ts`) that reuses `renderPreview`
and `renderPdf` without loading the editor or the draft store. Above the sheet it names the
person and repeats their contacts as real `mailto:`/`tel:`/`https:` links, because the sheet
itself is a picture of a printed page, where an address is ink. A sticky toolbar carries page
navigation for a resume that runs past one page (fed by the same measured page count the editor
uses), a zoom that widens the sheet rather than scaling it, so the text is laid out larger and
stays crisp, and print. Keys: `j`/`k` page, `+`/`-`/`0` zoom, `p` print, `d` download.

A reader can also take the resume as a starting point: **Open a copy in Papertrail** sends them
to the editor with the token (`/?copy=<token>`), which asks for a sign-in and then adds the
snapshot to their library as a new draft of their own. The request survives the sign-in round trip
(it is parked in `localStorage` for up to an hour), and the copy has no tie back to the original:
it is theirs to edit, and the owner's link is unaffected.

A pasted link previews as the draft's name, the person and title from the snapshot, and a fixed
card (`public/og.png`): the Worker rewrites the page's `<title>` and appends the Open Graph and
Twitter tags per share. The image is deliberately generic. The page is unguessable and
`noindex`, and rendering the actual resume into a preview image would put a fetchable picture of
someone's CV behind the same token. Regenerate the card with `pnpm build:og` (headless Chrome,
typeset in the same vendored faces as the sheet, with the mark from `src/assets/brand/`). The same
command refreshes the maskable PWA icon used by `public/site.webmanifest`.

## Tailoring

![The Tailor drawer: a keyword match reading "17 of 40 possible terms already appear", terms split into "already in your resume" and "worth reviewing", and a wording note flagging a role with no numbers](docs/media/tailor.png)

**Tailor for a job…**, a card action in the drafts drawer, duplicates a draft into a variant that
remembers where it came from (`Draft.baseId`) and what it targets (`Draft.target`), then opens the
**Tailor** drawer (the target icon in the app bar).

Paste a job description there and it is matched against the resume's own text for a quick wording
check: coverage plus separate lists of terms already present and worth reviewing. Common
job-posting boilerplate is excluded, and missing terms are deliberately not inserted into the
resume automatically. The matching is entirely local: `src/core/keywords.ts` extracts
frequency-ranked single words and repeated two-word phrases (special characters inside a token,
like `c++`, `c#`, `node.js`, survive tokenizing) and checks them word-boundary-aware against
`resumeText()`, which walks every visible piece of the resume and skips hidden entries and
invisible sections.

The **Wording** block above it proofreads the visible text: a word typed twice, a doubled space or a
space before a comma, an empty bullet, bullets in one section that end inconsistently or mix past and
present tense, duty-shaped openers like "Responsible for", first-person bullets, roles whose bullets
carry no numbers, and dates written more than one way across the resume. Findings are grouped by
section and quote the offending wording, so each one links back to the card that holds it.
`src/core/proofread.ts` is DOM-free and never rewrites anything. It names what it found and leaves
the decision alone. Hidden entries and invisible sections are skipped, as they are everywhere else.

The compatibility checklist flags common extraction problems without producing an ATS score or a
hiring prediction. Its read-back is generated lazily from the exported PDF and passed through the
same geometry-based PDF reader used by imports, so it reflects the file rather than reconstructing
ideal text from the resume model. Findings link back to the relevant editor card or appearance
control.

When a variant has a base draft, the drawer also shows a **Compared with base** block: entries
newly hidden in the variant, sections added, removed or hidden, and how many shared entries
changed. It is computed by the DOM-free `src/core/variant-diff.ts`, matching sections and entries
by id rather than position.

A tailored draft is an ordinary draft otherwise: it syncs, shares and deletes like any other. Its
application record keeps the company, role, job URL, stage, applied date and notes beside the
resume variant. The drafts drawer shows that context and can filter the library by application
stage. Tailoring and application fields are optional, so an older client or draft is unaffected;
the Worker stores them in dedicated columns on `drafts` (`worker/migrations/0004_tailoring.sql` and
`worker/migrations/0006_applications.sql`) rather than folding them into the resume JSON blob.

## Templates and appearance

![The six templates side by side: Classic, Sidebar, Ledger, LaTeX, Compact and Plain (ATS), each showing the same resume](docs/media/templates.png)

Six templates render the same resume six ways. Switching between them is instant and lossless.
Nothing about the content changes, only how it is set:

![Cycling through the template picker, the resume sheet re-typesetting on each choice](docs/media/templates.gif)

![The Appearance drawer open beside the sheet: template thumbnails, accent colour swatches and the typeface picker](docs/media/customize.png)

The **Customize** drawer carries the template picker, accent colour, typeface, size, spacing, page
size and margins. None of this is a branch in the rendering code: `src/core/style.ts` maps a
`TemplateKey` to a `Style` record describing every visual difference, and both the on-screen sheet
and the PDF writer read that one record. Adding a template means adding a row, not an `if`.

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
notices live in [`src/assets/fonts/licenses/`](./src/assets/fonts/licenses/NOTICE.md), and
each subsetted face carries its own copyright, license and license URL in its `name` table,
so the notice travels with the file wherever it is copied.

One caveat worth knowing: Source Serif 4 and Source Sans 3 carry the Reserved Font Name
"Source", and OFL 1.1 §3 bars a Modified Version, which a subset is, from using one. The
faces here keep their upstream family names, the usual convention for subsetting but not
what a strict reading allows. Renaming those two families resolves it.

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
has not, however, been through a formal conformance checker such as veraPDF. Treat the claim as
the author's intent, and validate before relying on it in a compliance context.

The **Plain (ATS)** template is the parser-first choice and the picker marks it as recommended.
Beyond dropping colour it reads every headed table as a labelled list (one line per row, each
value prefixed with its column header), leaves the photo off the page, and sets skills as running
text, so a system that flattens the PDF to text still sees each row intact. Those choices are
`Style` flags (`flattenTables`, `photo`, `typesetTags`) read by both the preview and the writer, and
the ATS check stops flagging tables and photos on a template that already handles them.

`tests/golden/` holds a reference PDF per template. `pnpm test` rebuilds each one and
compares bytes, so any change to layout, metrics, or serialization has to be deliberate.
After an intentional change, review the diff and re-record with `pnpm test:update-golden`.

## Editing

Sections are drag-reorderable and each one can be duplicated, hidden, or pinned to either
column of the two-column template. Entries carry an optional link and can be hidden
individually, which is useful for tailoring one draft per application without losing the
material. Undo and redo cover the whole resume and coalesce rapid typing into single steps.

The preview is a second editing surface: double-click any value on the sheet to edit it in place,
`Tab` / `⇧ Tab` to move to the next one, `Enter` to commit, `Esc` to abandon. Selecting text floats
a format bar with bold, italic, underline and link (`Ctrl`/`Cmd` + `K`) over it, and that works on
every field (a role, a date, a skill, a heading, your name), not only on the summary and
descriptions. One-line fields keep inline formatting only (no line breaks or lists), it is stored
as the same sanitised HTML the descriptions use, and it reaches the PDF, the `.docx` and the ATS
preview as real bold / italic / link runs. A value with no formatting left stays plain text. The
sidebar's inputs show that markup literally; edit those fields on the sheet to keep the formatting.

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
PDF engine, debounced, and reports the page count the exported file will have. When it reports
more than one page, a "Fit to one page" control appears next to it with a shortlist of settings
tweaks: denser spacing, narrower margins, a smaller size, the compact template, or a combination.
Each one is run through the same real engine, so the page count it promises is the page count you
get.

### Page flow

Every section card has a **Page flow** field with two toggles. **Start on a new page** pushes the
section to the top of a fresh page; the preview marks the spot with a dashed "New page" line (the
on-screen sheet is one continuous column, so the real break only happens in the PDF, in print, and
in the `.docx`). **Keep entries whole** (or **Keep on one page** for a section without entries)
stops an entry from being split across two pages and keeps the heading with the first entry; a
section without entries is moved whole. A block taller than a page still splits, because there is
nowhere else for it to go. Both are off by default, so an existing draft paginates exactly as
before.

The PDF engine implements keep-together by drawing the block in place, and if that crossed a page
while the block had not started at the top of one, rolling the attempt back (page operators,
links, marked content and the structure tree alike) and drawing it again from a fresh page
(`keepTogether` in `src/pdf/doc.ts`). In Word the same flags become `pageBreakBefore`,
`keepNext` and `keepLines`.

## Import and export

### Word

**Download .docx** in the Drafts panel writes the current draft as a Word document with no
runtime dependency: `src/interchange/docx.ts` emits the WordprocessingML parts and
`src/interchange/zip-write.ts` packs them into a stored (uncompressed) zip. The layout is one
ATS-friendly flow with no sidebar, no skill chips and no photo, but it carries over the template's
fonts (mapped to Georgia/Arial, since the vendored faces are not embedded), sizes, accent colour,
heading rules, page size and margins, so it reads as the same resume. Rich descriptions become
real Word bullets and numbered lists with bold/italic/underline runs and live hyperlinks; a headed
matrix becomes a real table with spanning subheads and right-aligned columns; the page-flow flags
map onto Word's own paragraph properties. The output round-trips through Papertrail's own `.docx`
importer, which is what `tests/docx-export.test.ts` checks.

Importing a `.docx`, via **Import a Word file** in the same panel, reads the text, section
structure and tables of any Word resume into a new draft.

### PDF

**Import a PDF** reads the text of an existing resume into a new draft. `src/import/pdf/` is a
self-contained PDF reader with no runtime dependency: an object lexer, the `Flate`/`LZW`/`ASCII85`
/`ASCIIHex`/`RunLength` filters with PNG and TIFF predictors, `ToUnicode` and `Differences`
character maps, and a content-stream interpreter that records where every glyph was painted. The
file is read by scanning for `N G obj` markers rather than by trusting its cross-reference table,
because plenty of exporters write one that no longer survives a later edit.

A PDF records glyph positions, not meaning, so everything above the wording is inferred from
geometry: lines from shared baselines, spaces from horizontal gaps, columns from a vertical gutter
(so a sidebar resume is read one column at a time rather than interleaved), bullets from their
marker, headings from type size and weight, and wrapped lines are rejoined only when the line above
ran to the column's right edge. Links come from the page's `/Link` annotations. Every PDF import
says so in its notes, so check the result.

Encrypted PDFs are refused with an explanation rather than half-read, and a scan with no text layer
is reported as such instead of importing an empty draft. The reader is loaded on demand, so it
costs nothing until someone picks a file.

### JSON Resume

The Drafts import/export panel reads and writes [JSON Resume](https://jsonresume.org/schema/)
(schema v1.0.0) alongside Papertrail's own format. Pasting or choosing a `.json` file that looks
like a JSON Resume document (a `basics` object, or a `$schema` mentioning `jsonresume`) converts
it into a new draft via `src/interchange/json-resume.ts`, which is DOM-free and reusable outside
the editor; anything that couldn't be mapped one-to-one is listed under the import result the way
a `.docx` import lists its notes. "Download JSON Resume" writes the current draft back out in the
same schema, and "Download .json" writes the plain Papertrail export envelope.

## Tests

| File                       | Covers                                                                 |
| -------------------------- | ---------------------------------------------------------------------- |
| `tests/font.test.ts`       | The TrueType parser, subsetter and WOFF reader, plus the shipped faces |
| `tests/sanitize.test.ts`   | The rich-text sanitizer and URL scheme filter                          |
| `tests/doc.test.ts`        | PDF object graph and page geometry                                     |
| `tests/color.test.ts`      | Colour parsing and mixing                                              |
| `tests/golden.test.ts`     | Byte comparison against a reference PDF per template                   |
| `tests/app.test.ts`        | A real boot of the UI against `index.html` under jsdom                 |
| `tests/pdf-import.test.ts` | The PDF reader, including a round trip through our own PDF writer      |
| `tests/proofread.test.ts`  | The wording rules, including what each one deliberately leaves alone   |

The font tests run against the checked-in `.woff` files rather than a fixture, so a bad
`pnpm build:fonts` run fails here rather than silently shipping.

## License

Papertrail is MIT licensed; see [LICENSE](./LICENSE). The vendored fonts are not covered by
it; see [the font notices](./src/assets/fonts/licenses/NOTICE.md).
