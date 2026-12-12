# Papertrail agent guide

## What this is

Papertrail: a local-first resume builder (vanilla TypeScript on Vite+, no UI framework) plus a
Cloudflare Worker (`worker/`) that serves the built app, handles sign-in (Google, GitHub, email
magic link), and backs draft sync and share links with D1. `@spoar/sdk` is the one runtime
dependency: the app imports it dynamically and the Worker uses its `/proxy` export. Keep it
dynamic, and keep the portable build free of it entirely.

`README.md` is a short landing page; the accurate reference lives in `docs/`: `docs/FEATURES.md`
(behaviour, share links, import/export), `docs/ARCHITECTURE.md` (PDF, fonts, layout, tests) and
`docs/deployment.md` (OAuth, D1, Resend, analytics env). Read those rather than re-deriving the
details. `reference/` holds the original single-file app this codebase was ported from; it is a
frozen snapshot, not something to edit or keep in sync.

## Commands

| Command                    | Does                                                                        |
| -------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                 | `vp dev` on port 5173 (strict), `/api` and `/_ra` proxied to `:8787`        |
| `pnpm dev:menu`            | `scripts/dev.sh`: dev-menu if installed, else Vite and Wrangler together    |
| `pnpm build`               | `tsc --noEmit`, then the production build to `dist/`                        |
| `pnpm build:single`        | The editor alone, inlined into one portable `dist-single/index.html`        |
| `pnpm build:worker`        | `build`, then a production `wrangler deploy --dry-run`                      |
| `pnpm migrate:prod`        | Apply D1 migrations to the remote production database                       |
| `pnpm deploy`              | `build`, `migrate:prod`, then deploy the Worker to production               |
| `pnpm build:fonts`         | Regenerate `src/assets/fonts/` from upstream releases                       |
| `pnpm build:og`            | Regenerate `public/og.png`, the share-link preview card                     |
| `pnpm build:shots`         | Regenerate `docs/media/` from a running `pnpm dev` (needs Chrome/ffmpeg)    |
| `pnpm typecheck`           | App typecheck                                                               |
| `pnpm typecheck:worker`    | Worker typecheck (separate tsconfig, run both)                              |
| `pnpm lint` / `lint:fix`   | `vp lint` (Oxlint), `--max-warnings 0`                                      |
| `pnpm format` / `:check`   | `vp fmt` (Oxfmt) write / check (CI enforces the check)                      |
| `pnpm test` / `test:watch` | App suite (`tests/`) through `vp test` (Vitest 5)                           |
| `pnpm test:worker`         | Worker suite on Vitest 4 via `@cloudflare/vitest-pool-workers`; build first |
| `pnpm test:update-golden`  | Re-record `tests/golden/*.pdf` after an intentional change                  |

One test file or case: `pnpm exec vp test run tests/doc.test.ts`, `pnpm exec vp test run -t "case name"`.
Worker: `pnpm -C worker exec vitest run test/shares.test.ts`. The app
suite runs with `--no-experimental-webstorage` (set in `vite.config.ts`), since Node 25+ ships a
global `localStorage` that shadows jsdom's.

CI (`.github/workflows/ci.yml`) runs typecheck, typecheck:worker, lint, format:check, test, build,
test:worker. The build comes before the Worker tests because the Worker page tests read the
built pages through the assets binding; do the same locally.

The Worker runs under `wrangler dev --config worker/wrangler.jsonc`. It runs first for every
request (`run_worker_first`): it answers `/api/*`, proxies `/_ra` to the analytics API, renders
`/s/<token>` from `share.html`, and otherwise fetches the page from the assets binding and
localizes it. In dev, the `pageRoutes` Vite plugin stands in for the page routing (`/app`, the
static pages, `/nl/...`, `/s/<token>`). `worker/.dev.vars` pins `APP_ORIGIN=http://localhost:5173`,
which is why the Vite port is `strictPort`: a drifted port makes every authenticated write 403 and
sync degrades silently to "Saved locally".

## Architecture

**Entry points.** `index.html` → `src/landing.ts` (marketing page at `/`). `app.html` →
`src/main.ts` (editor at `/app`). `share.html` → `src/share.ts` (read-only `/s/<token>` viewer,
reuses `renderPreview` and `renderPdf` without the editor or the draft store). `privacy.html`,
`terms.html`, `changelog.html`, `features.html` and `guide.html` are static pages sharing
`src/static-page.ts` (analytics, i18n, and the opt-out switch only `privacy.html` carries). The
landing and static pages are styled by `src/styles/landing.css`. Keep the landing and share entry
points free of editor-only code. All pages are rollup inputs in the normal build; the singlefile
build ships only the editor, renamed to `dist-single/index.html`.

**Layered, DOM-free core.** `src/core/` holds the domain model with no DOM access: `types.ts`
(discriminated `Section` union + `is*`/`has*` narrowing guards; prefer these over
`section.type === …` at call sites), `state.ts` (defaults + `migrate()` schema upgrades, which
every load path runs), `style.ts`, `history.ts`, `merge.ts`, `table.ts`, `backup.ts`,
`recovery.ts`, `constants.ts`.

**Templates are data, not branches.** `src/core/style.ts` maps a `TemplateKey` to a `Style` record
describing every visual difference. Both the preview and the PDF writer read that record; neither
should test the template key directly.

**App wiring** lives in `src/app/`: `store.ts` owns the live `Resume` and the `Library` and is the
only module that persists; `render.ts` is the orchestrator (`renderAll` / `renderPreviewOnly` /
`renderEditorOnly`); `refresh.ts` exists solely to break the import cycle, so leaf UI modules call
`refreshAll()` etc. rather than importing `render.ts`; `chrome.ts` wires the top bar, drawers, view
tabs and shortcuts. `main.ts` calls `setRefreshers(...)` first, then each module's `wire*()` once,
then renders.

**UI** is `src/ui/`, split by surface (`editor/`, `preview/`, `library/`, `drawer/`, `toolbar/`,
`tour/`, `landing/`, `share/`, `dom/`). Everything is built with `el()` from `src/ui/dom/el.ts`;
`byId()` throws on a missing element so a markup typo fails at boot. `el()` skips
`null`/`undefined`/`false` attributes, so `{ disabled: busy }` behaves like the boolean attribute
it looks like.

**PDF** is `src/pdf/`, a self-contained PDF 1.7 writer producing tagged, font-embedding output.
Pipeline: `render-pdf.ts` (`loadFamilies` → `loadPhoto` → `createFontSet` → `buildPdfDoc` →
`serializePdf`); `export-pdf.ts` is only the button's UI wrapper. `src/ui/preview/measure-fit.ts`
runs the real engine (`buildPdfDoc`), debounced, to report the exact exported page count, so the
preview and the export cannot disagree. `keepTogether` in `doc.ts` relies on drawing being
append-only (page ops, links, and the kids of the currently open structure elements) so a
straddling block can be rolled back and redrawn on a fresh page. Keep that invariant if you touch
`doc.ts`.

**Interchange** is `src/interchange/`: `json-resume.ts` (DOM-free) and `docx.ts` + `zip-write.ts`
(Word export; `docx.ts` reuses `parseRich` from `pdf/rich.ts`, so it needs a DOM). `src/import/`
holds the readers: `docx.ts` + `zip.ts` for Word, and `pdf/`, a self-contained PDF reader (lexer,
filters, character maps, content-stream interpreter, geometric layout). Both funnel into
`to-resume.ts`, which maps `DocBlock[]` onto a `Resume`; the mapper is shared, so a change for one
format changes the other. The `.docx` exporter's output must keep round-tripping through the
`.docx` reader, and `tests/pdf-import.test.ts` round-trips the PDF writer through the PDF reader.
`importPdf` (`src/import/index.ts`) loads `pdf/` with a dynamic `import()`: keep it off the static
graph, it is a whole parser.

**Fonts** are vendored and subsetted (`src/assets/fonts/`, checked in). `src/font/` is a bespoke
TrueType parser/subsetter/WOFF reader; `scripts/build-fonts.mjs` uses it to produce those files.
The same artefacts feed `@font-face` in the preview and the `FontFile2` programs in the PDF: never
introduce a second font source for either path. Coverage is Latin only; `pdf/coverage.ts` surfaces
missing glyphs before export.

**Storage** is behind the `DraftStore` seam (`src/storage/draft-store.ts`), implemented by
`local-draft-store.ts`; `account-sync.ts` layers cloud sync on top. Deletion writes a tombstone
(`core/merge.ts`, `Library.deleted`) rather than dropping the draft, and the server never treats a
draft's absence from an upload as a deletion. Without that, a stale device re-uploads and undoes
the delete. Preserve it on both sides (`saveLibrary` in `worker/src/library.ts`).

**Analytics** is `src/analytics/`, the only app code that touches `@spoar/sdk`. `events.ts` is
the allowlist: `track()` accepts nothing outside the `ProductEvent` union, so a new event has to be
declared first. `track.ts` loads the SDK and its plugins with a dynamic `import()`, holding events
raised before it lands. The `if (PORTABLE) return` at the top of `startAnalytics` is what lets
rollup drop that import; folding it into `readConfig()` would silently put the tracker back into
`dist-single/index.html`. Two invariants, both covered by `tests/analytics.test.ts`: the share
viewer reports its path as `/s`, never `/s/<token>` (a token is a capability and would otherwise be
filed in plain text), and no resume content may ever reach event `props` (page titles are scrubbed
too). Config comes from `VITE_RA_CONFIG` at build time (`{project, key, endpoint: "/_ra"}`); unset,
as in `pnpm dev`, means nothing is loaded or sent. The browser posts to `/_ra` on its own origin
and the Worker forwards with the `RA_SECRET` key.

**i18n** is `src/i18n/`: English/Dutch interface text only, resume content is never translated.
`messages/<area>.ts` hold typed `en`/`nl` dictionaries (a missing Dutch key fails typecheck); code
calls `t()`/`plural()`, static markup uses `data-i18n`, `data-i18n-html`, `data-i18n-attr` and
`data-locale` blocks. Those hooks are applied twice: by `translateDom` in the browser and by
`worker/src/locale.ts` (`HTMLRewriter`) before the page is sent, which is what avoids an English
flash. Keep the two in step, and keep `messages/` DOM-free since the Worker bundles it. Dutch
marketing pages live under `/nl` and declare `hreflang`; the editor and share viewer take the
locale from the `papertrail_locale` cookie, then `Accept-Language`. UI built once must relabel via
`onLocaleChange`. The Vite dev server and the portable build have no Worker, so there translation
is client-side only.

**Worker** is `worker/src/`: `index.ts` holds the plain `URL`-pathname `route()` and page serving,
`api.ts` dispatches `/api`, with `auth.ts`, `oauth.ts`, `email-auth.ts`, `session.ts`,
`library.ts`, `shares.ts`, `share-page.ts`, `http.ts`, `env.ts` and `locale.ts` beside it.
`structured-data.ts` writes the JSON-LD of every public page from the message dictionaries, in the
served language, so the HTML files carry none. Unknown paths get the localized `404.html`.
Routes: `/api/auth/{providers,google,github,email,email/callback,callback,logout,me}`,
`DELETE /api/account`, `/api/library` (GET/PUT), `/api/shares` CRUD (plus `/refresh` and
`/activity`), and the public unauthenticated `/api/shared/:token` and `/api/shared/:token/event`
(rate-limited via the `SHARED_RATE_LIMIT` binding). Writes are same-origin checked against
`APP_ORIGIN`. Sign-in is provider-agnostic: OAuth providers share `startAuth`/`finishAuth`, each
contributing an authorize URL and a `Profile`; the `email` provider is a magic link
(`startEmailAuth`/`finishEmailAuth`, Resend over plain `fetch`, SHA-256 token hashes in
`login_tokens`) with no authorize URL. All of them end at `linkIdentity`, which maps a `Profile`
onto a user via the `identities` table. Read its comment before touching the email-linking rule,
and note that a `Profile` with no `name` must never overwrite one that has it. `startSession` is
the only place a session cookie is minted. Schema changes go in `worker/migrations/`; a deploy
without `wrangler d1 migrations apply` (`pnpm migrate:prod`, which `pnpm deploy` runs) breaks both
share links and ordinary sync.

## Conventions

Oxlint (the `lint` block in `vite.config.ts`) enforces `func-style: declaration` (standalone functions are
declarations, callbacks are arrows), no empty catch (swallow with `noop()` from `@/shared/noop`),
`type` over `interface`, and inline type imports. Comments document _why_ (invariants, traps) or
the public surface of a helper via JSDoc; no explanatory comments beyond that.

Other hard settings: `verbatimModuleSyntax` + inline type imports (`import { type Foo }`),
`noUncheckedIndexedAccess`, `noUnusedLocals`/`Parameters`, `@` alias for `src/`, Oxfmt (the `fmt` block in
`vite.config.ts`) with no semicolons, single quotes and four-space indent. Cross-module imports use `@/…`; siblings inside
`src/pdf/` use relative paths.

Commits follow Conventional Commits (`feat(share): …`, `fix: …`, `chore(worker): …`). PRs should
name the affected surfaces (editor, PDF, sync, Worker), include screenshots for visual changes, and
call out golden-file updates and any new Worker secrets or migrations.

Never commit OAuth credentials or Worker secrets: set them with `wrangler secret put`, and keep
deployment-specific D1 IDs and origins in `worker/wrangler.jsonc`.

## Icons

Icons are inline SVG path strings in the `IC` map in `src/ui/dom/icons.ts`, drawn on a 24×24
viewBox with `currentColor`. They are the Reicon Outline weight, copied in verbatim (coordinates
rounded to two decimals) so the bundle keeps no runtime dependency; `app.html` and `share.html`
inline the same markup for the icons in their static markup. When adding or changing an icon, read
`.agents/llms-reicon.txt` (the Reicon library reference) and take the path from Reicon rather than
hand-rolling one or pulling it from elsewhere.

## Tests

`tests/` runs under `vp test` (Vitest 5, imported from `vite-plus/test`), with jsdom where needed (`// @vitest-environment jsdom` per file);
`tests/app.test.ts` boots the real UI against `app.html`. `tests/golden.test.ts` byte-compares a
reference PDF per template and fixture: any change to layout, metrics, font data or serialization
fails it. Review the diff deliberately, then `pnpm test:update-golden`. Font tests run against the
checked-in `.woff` files, so a bad `build:fonts` fails there rather than shipping.

`worker/test/` uses the Workers pool with migrations applied per run
(`worker/test/apply-migrations.ts`). That pool supports only Vitest 4, so `worker/` is its own pnpm
workspace package (`worker/package.json`) pinned to Vitest 4, and its tests import from `vitest`;
the `prefer-vite-plus-imports` lint rule is off there. Move it to `vite-plus/test` once the pool
supports Vitest 5.
