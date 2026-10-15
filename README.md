<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/wordmark.png" />
    <img src="src/assets/brand/wordmark-light.png" width="300" alt="Papertrail" />
  </picture>
</p>

<p align="center">
  A free, local-first resume builder that writes a real PDF in your browser.<br />
  Import the resume you already have, edit it on the page itself,<br />
  and hand out a read-only link a recruiter opens without signing up.<br />
  No account required, no watermark, no export limit.
</p>

<p align="center">
  <img src="https://shieldcn.dev/github/remcostoeten/Papertrail-online-resume-editor/ci.svg?font=jetbrains-mono" alt="CI" />
  <img src="https://shieldcn.dev/github/remcostoeten/Papertrail-online-resume-editor/license.svg?font=jetbrains-mono" alt="license" />
  <img src="https://shieldcn.dev/badge/storage-local--first-black.svg?font=jetbrains-mono" alt="storage local-first" />
  <img src="https://shieldcn.dev/badge/UI-no%20framework-black.svg?font=jetbrains-mono&logo=typescript" alt="UI no framework" />
  <img src="https://shieldcn.dev/badge/PDF-hand--written-black.svg?font=jetbrains-mono" alt="PDF hand-written" />
  <img src="https://shieldcn.dev/badge/edge-Cloudflare-black.svg?font=jetbrains-mono&logo=cloudflare" alt="edge Cloudflare" />
</p>

<p align="center">
  <img src="docs/media/inline-edit.gif" width="100%" alt="Double-clicking a job title on the resume sheet and typing a new one, with the page reflowing live" />
</p>
<p align="center">
  <sub>The editor at <a href="https://papertrail.cv/app">papertrail.cv/app</a>, captured in real time and uncut. The sheet is the document, not a preview of it: double-click any value and you are typing into the resume.</sub>
</p>

Most resume editors get this backwards. They hand you sidebars, colour blocks and decorative
flourishes, exactly the things a resume does not need. A resume should be plain, readable and out
of its own way. Try it without installing anything at
[papertrail.cv](https://papertrail.cv).

- Import the resume you already have (PDF, `.docx` or JSON Resume) and edit it immediately
- Double-click any value **on the sheet** to type into the resume, with a live page count
- **Download PDF** writes a real vector PDF: tagged for screen readers, fonts embedded, no print dialog
- Read-only share links at `/s/<token>`, snapshot not live view, with an anonymous open log
- Six templates, switched instantly and losslessly; nothing about the content changes
- Sign in with Google, GitHub or a mailed link (there is no password) and your drafts follow you
- Every keystroke saved, up to 30 checkpoints per draft, deletes recoverable
- The interface in English and Dutch, rendered in your language on the server with no flash of English

Everything the app does is in [FEATURES.md](docs/FEATURES.md). How it is built, from the PDF
writer to the font subsetter, is in [ARCHITECTURE.md](docs/ARCHITECTURE.md), and running your
own instance is in [deployment.md](docs/deployment.md).

## Privacy

Papertrail is usable without an account, and **nothing leaves your browser until you sign in**.
Drafts live in `localStorage` behind a storage seam; signing in syncs them to Cloudflare D1, merged
by timestamp so a guest draft is never lost by signing in. The PDF is written in the page, so your
resume is never uploaded to export it.

The one runtime dependency is [`@spoar/sdk`](https://www.npmjs.com/package/@spoar/sdk), a
cookie-free analytics client, loaded lazily and absent from the portable build entirely. It reports
pageviews, web vitals and named product events through the Worker to a self-hosted Spoar API.
**No resume content is ever sent**: no page sends its title, and the share viewer reports its path
as `/s` rather than `/s/<token>`, so a share token never reaches the analytics database.
[Privacy](https://papertrail.cv/privacy) lists what is collected and carries a switch to turn it
off; `Do Not Track` and Global Privacy Control turn it off with no action.

## Development

Node.js 22 and pnpm. The Worker needs `wrangler`.

```bash
pnpm install
pnpm dev            # Vite on 5173, /api proxied to the Worker on 8787
pnpm test           # Vitest, including byte-for-byte golden PDF comparisons
pnpm build          # tsc --noEmit, then production build to dist/
```

CI runs typecheck (app and Worker), lint, format check, tests (app and Worker) and build on every
push and pull request. The full command list is in [ARCHITECTURE.md](docs/ARCHITECTURE.md);
deploying your own copy (OAuth clients, D1, Resend, secrets) is in
[deployment.md](docs/deployment.md).

## License

[MIT](./LICENSE). The vendored fonts are not covered by it; see
[the font notices](./src/assets/fonts/licenses/NOTICE.md).

<br/>

xxx,<br/>
[Remco Stoeten](https://remcostoeten.com)
