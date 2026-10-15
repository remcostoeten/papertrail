# Features

What Papertrail does, surface by surface. How it is built is in
[ARCHITECTURE.md](ARCHITECTURE.md); running your own copy is in [deployment.md](deployment.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/editor-dark.png" />
  <img src="media/editor-light.png" alt="The Papertrail editor: a section list, a form pane, and the live resume sheet beside them" />
</picture>

## The draft library

![The drafts drawer: five resume cards in a grid, each with edit, duplicate, share and delete actions](media/drafts.png)

Every resume is a draft in a library, and every keystroke is saved as you make it. There is no
save button, and nothing to lose by closing the tab. Drafts can be sorted by name or by when you
last touched them, and each card renders its own thumbnail, so you pick the right variant by
looking at it rather than by reading names.

![Opening the drafts drawer, switching between grid and list, and opening a different resume](media/library.gif)

## Sign-in and sync

Papertrail stays usable without an account. Signing in synchronizes the existing draft library
to D1; local and cloud drafts are merged by their `updated` timestamp, so a local guest draft is
never discarded merely by signing in.

Deleting a draft writes a tombstone rather than dropping the row, and the server never treats a
draft's absence from an upload as a deletion. Without that, a device that still had the draft
would re-upload it on its next sync and undo the delete.

**Google, GitHub and a mailed link** all sign you in. An account is a row in `users`; each provider
is a row in `identities` pointing at it, so the same person reaches the same library whichever they
use. A provider that is new to an account links onto the account already holding that email
address. That is safe only because every provider here reports an address it verified itself
(Google's `email_verified`, GitHub's `/user/emails`, and for a mailed link the fact that the link
arrived at all). An identity that already exists keeps the account it was first attached to even if
the provider later reports a different email, so nobody can take an account over by moving their
address to it. Only providers with credentials configured are offered, and the sign-in menu is what
the app builds from `/api/auth/providers`.

There is no password anywhere. **Email sign-in** posts an address to `/api/auth/email`, which mails
a one-time link to `/api/auth/email/callback?token=…`. Only the SHA-256 of the token is stored, in
`login_tokens`; the link expires after 15 minutes and is spent by the single `UPDATE` that stamps
`used_at`, so a replay finds nothing to spend. The route answers `204` whatever happened (unknown
address, failed send, cooldown), because any other answer would tell a caller which addresses have
an account. One live link per address per minute, and a per-IP budget on top, keeps the form from
being used to mail someone repeatedly. A mailed link carries no display name, so signing in that
way never overwrites the name Google or GitHub already put on the account.

One caveat worth knowing: the link is spent by the `GET` the mail client issues, so a corporate
scanner that pre-fetches links will burn it before the reader clicks. Gmail and the like do not;
if it ever becomes a problem, the fix is a confirmation page that spends the token on a `POST`.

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

## Share links

![The read-only share viewer: the person's name and clickable contacts above the resume sheet, with zoom, print, download and "Fork this resume" in the bar](media/share.png)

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
downloads, forks and prints), reachable from the chart button in the drafts drawer, which
shows a fortnight of opens and the most recent events. The log is anonymous by construction:
the Worker stores a timestamp, the kind of event, the country Cloudflare reports and the bare
host a reader arrived from, and never an IP address, user agent or anything identifying. Opens
and forks are recorded server-side; the rest are reported by the viewer over `POST
/api/shared/:token/event`, which is same-origin and rate-limited.

The viewer is its own entry point (`share.html` → `src/share.ts`) that reuses `renderPreview`
and `renderPdf` without loading the editor or the draft store. Above the sheet it names the
person and repeats their contacts as real `mailto:`/`tel:`/`https:` links, because the sheet
itself is a picture of a printed page, where an address is ink. A sticky toolbar carries page
navigation for a resume that runs past one page (fed by the same measured page count the editor
uses), a zoom that widens the sheet rather than scaling it, so the text is laid out larger and
stays crisp, and print. Keys: `j`/`k` page, `+`/`-`/`0` zoom, `p` print, `d` download.

**Forking.** A reader can take the resume as a starting point, but only if the owner has said so:
**Let readers fork this into their own Papertrail** in the drafts drawer is off for every link,
including ones that already exist. With it on, the viewer grows a **Fork this resume** button that
sends the reader to the editor with the token (`/?copy=<token>`), which asks for a sign-in and then
adds the snapshot to their library as a new draft of their own. The request survives the sign-in
round trip (it is parked in `localStorage` for up to an hour), and the copy has no tie back to the
original: it is theirs to edit, and the owner's link is unaffected. Turning the setting off again
closes the door on new forks without disturbing the count of the ones already taken.

The drawer counts **distinct accounts**, not clicks. The completed fork goes through `POST
/api/shared/:token/fork`, which needs a session, refuses a link whose owner has not opened it to
forking, and deduplicates on `(token, account)`, so retrying, or forking again from a second
device, stays one fork, and the owner opening their own link is not counted at all. That route is
the only thing that can mint a `fork` event; the viewer cannot report one. What the viewer does
report is the _intent_, once per browser, which is why the activity summary can read
`1 forks of 3 started`: the gap is the readers who clicked and never signed in.

A pasted link previews as the draft's name, the person and title from the snapshot, and a fixed
card (`public/og.png`): the Worker rewrites the page's `<title>` and appends the Open Graph and
Twitter tags per share. The image is deliberately generic. The page is unguessable and
`noindex`, and rendering the actual resume into a preview image would put a fetchable picture of
someone's CV behind the same token. Regenerate the card with `pnpm build:og` (headless Chrome,
typeset in the same vendored faces as the sheet, with the mark from `src/assets/brand/`). The same
command refreshes the maskable PWA icon used by `public/site.webmanifest`.

## Language

The interface is available in English and Dutch; resume content is never translated. The EN/NL
switch sits in the top bar of the editor, the share viewer, the landing page and the static
pages. The first visit follows the browser's language preference; a choice made with the switch
is kept in `localStorage` and in the `papertrail_locale` cookie.

On the hosted site the landing and the static pages have a Dutch URL under `/nl` (`/nl`,
`/nl/features`, `/nl/guide`, and so on) and declare each other with `hreflang`, so both languages
are indexed. The Worker renders each URL in its language before sending it, and sends a Dutch
reader (cookie first, then `Accept-Language`) who opens an English URL to the Dutch one; a Dutch
URL is never redirected away from. The editor and share viewer keep one URL and are rendered in
the negotiated language. The Vite dev server and the portable build have no Worker and translate
in the browser instead.

## Templates and appearance

![The six templates side by side: Classic, Sidebar, Modern, Academic, Compact and Simple, each showing the same resume](media/templates.png)

Six templates render the same resume six ways. Switching between them is instant and lossless.
Nothing about the content changes, only how it is set:

![Cycling through the template picker, the resume sheet re-typesetting on each choice](media/templates.gif)

![The Appearance drawer open beside the sheet: template thumbnails, accent colour swatches and the typeface picker](media/customize.png)

The **Customize** drawer carries the template picker, accent colour, typeface, size, spacing, page
size and margins. None of this is a branch in the rendering code: `src/core/style.ts` maps a
`TemplateKey` to a `Style` record describing every visual difference, and both the on-screen sheet
and the PDF writer read that one record. Adding a template means adding a row, not an `if`.

The **Simple** template is the parser-first, ATS-friendly choice for application portals. The
picker recommends **Classic** as the strongest all-round choice rather than implying one layout is
best for every application. Beyond dropping colour, Simple reads every headed table as a labelled
list (one line per row, each value prefixed with its column header), leaves the photo off the page,
and sets skills as running text, so a system that flattens the PDF to text still sees each row
intact. Those choices are `Style` flags (`flattenTables`, `photo`, `typesetTags`) read by both the
preview and the writer.

## Editing

![Double-clicking a job title on the sheet and typing a new one, with the resume reflowing live](media/inline-edit.gif)

Sections are drag-reorderable and each one can be duplicated, hidden, or pinned to either
column of the two-column template. Entries carry an optional link and can be hidden
individually, which is useful for keeping one draft per application without losing the
material. Undo and redo cover the whole resume and coalesce rapid typing into single steps.

The preview is a second editing surface: click any value on the sheet to edit it in place,
`Tab` / `⇧ Tab` to move to the next one, `Enter` to commit, `Esc` to abandon. Selecting text floats
a format bar with bold, italic, underline and link (`Ctrl`/`Cmd` + `K`) over it, and that works on
every field (a role, a date, a skill, a heading, your name), not only on the summary and
descriptions. One-line fields keep inline formatting only (no line breaks or lists), it is stored
as the same sanitised HTML the descriptions use, and it reaches the PDF and the `.docx` as real
bold / italic / link runs. A value with no formatting left stays plain text. The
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
