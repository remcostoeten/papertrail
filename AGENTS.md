# Repository Guidelines

## Project Structure & Module Organization

Papertrail is a local-first resume builder. Application code is in `src/`: `core/` contains DOM-free domain logic, `app/` wires state and rendering, `ui/` contains editor, preview, drawer, and DOM components, and `pdf/` is the self-contained PDF writer. Browser persistence and sync clients live in `src/storage/`; styles are separated by concern in `src/styles/`. Vendored font assets are in `src/assets/fonts/`.

The Cloudflare Worker and D1 migrations live in `worker/`. Browser tests are in `tests/`; PDF fixtures in `tests/golden/` are intentional byte-level snapshots. The landing page (`index.html`, `src/landing.ts`) is served at `/` and the editor (`app.html`, `src/main.ts`) at `/app`. Keep the read-only share entry point (`share.html`, `src/share.ts`) and the landing page independent of editor-only code.

## Build, Test, and Development Commands

- `pnpm dev` starts Vite with hot reload.
- `pnpm build` typechecks and creates the production bundle in `dist/`.
- `pnpm test` runs the Vitest suite, including PDF golden comparisons.
- `pnpm test:worker` runs Worker tests with the Worker Vitest config.
- `pnpm lint` enforces oxlint with zero warnings; `pnpm format:check` verifies oxfmt formatting.
- `pnpm build:worker` validates the application and Worker deployment configuration without deploying.

Run `pnpm test:update-golden` only after deliberately reviewing a PDF output change.

## Coding Style & Naming Conventions

Use TypeScript with oxfmt formatting (four-space indentation, single quotes, no semicolons). Prefer `function` declarations for standalone functions and arrow functions for callbacks. Use `type` imports when imports are type-only. Avoid explanatory comments; express intent through names and structure. Do not leave `catch` blocks empty—handle the error or use the shared `noop` helper for intentional swallowing.

Name one local, non-exported type `Props`; otherwise use descriptive type names. Tests use `*.test.ts` names and should sit in `tests/` (or `worker/test/` for Worker behavior).

## Icons

When working with Reicon icons, consult `.agents/llms-reicon.txt` for the library reference and usage conventions.

## Commit & Pull Request Guidelines

Follow the established Conventional Commit pattern, such as `feat(share): add public links`, `fix: correct PDF serialization`, or `chore(worker): update migrations`. Keep commits focused and include relevant tests.

Pull requests should describe the behavior change, identify affected surfaces (editor, PDF, sync, or Worker), link the issue when available, and include screenshots for visual changes. Call out deliberate golden-file updates and any required Worker secrets or migration steps.

## Security & Configuration

Never commit OAuth credentials or Worker secrets. Configure Google credentials with `wrangler secret put` and keep deployment-specific D1 IDs and origins in `worker/wrangler.jsonc`.
