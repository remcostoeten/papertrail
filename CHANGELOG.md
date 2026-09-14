# Changelog

Papertrail is still moving quickly. This log is reconstructed from the repository history and
keeps the useful product changes together, rather than listing every maintenance commit.

## 14 September 2026

### Added

- The whole interface (editor, share viewer, landing, changelog and legal pages) in English and Dutch, with an EN/NL switch in the top bar.
- Server-side language selection: the Worker renders each page in the reader's language (cookie, then `Accept-Language`), so there is no flash of English.

### Changed

- `papertrail.cv` is the canonical origin in canonical links, social previews, structured data, `robots.txt` and the sitemap.
- The privacy page documents the `papertrail_locale` cookie.

## 24 August 2026

### Added

- A standalone landing page, separate from the editor, with a live résumé example and template picker.
- A public changelog page at `/changelog`, linked from the landing page and sitemap.
- Passwordless sign-in by emailed link.
- Worker typechecking and tests in CI.

### Changed

- Swapped ESLint and Prettier for Oxlint and Oxfmt.
- Prevented the editor from briefly painting unstyled during startup.

## 23 August 2026

### Added

- Share-view analytics and proofreading improvements.
- A library walkthrough and refreshed README media.

### Fixed

- Unavailable PDF glyphs now map to visible fallbacks, and tagged PDF artifacts are cleaner.

## 21 August 2026

### Added

- Application tracking and draft recovery.
- The first complete résumé editor, with four templates, local drafts, and real PDF output.
- Copy-from-share, tailoring tools, an ATS/keywords view, a guided tour, and PDF, DOCX, and JSON interchange.
- Link previews for public share links.

## 20 August 2026

### Added

- Public share links, link labels, and deletion tombstones for synced libraries.
- Section navigation, collapsible editing, table sections, inline preview editing, and DOCX import.
- Optional account sync backed by a Cloudflare Worker and D1.
- Undo/redo history, keyboard shortcuts, page setup, column controls, and section presets.
- Subsetted font embedding in exported PDFs.

## 19 August 2026

### Added

- The vanilla TypeScript application and its pure PDF module test suite.
- Golden-file coverage across all four templates.
- Static AFM font metrics, replacing runtime canvas measurement.
