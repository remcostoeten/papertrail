<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/wordmark.png" />
    <img src="src/assets/brand/wordmark-light.png" width="300" alt="Papertrail" />
  </picture>
</p>

<p align="center">
  A free resume builder that runs in your browser and downloads your resume as a PDF.
</p>

<p align="center">
  <a href="https://github.com/remcostoeten/papertrail/actions/workflows/ci.yml"><img src="https://shieldcn.dev/github/remcostoeten/papertrail/ci.svg?font=jetbrains-mono" alt="CI" /></a>
  <img src="https://shieldcn.dev/badge/license-MIT-black.svg?font=jetbrains-mono" alt="license MIT" />
  <img src="https://shieldcn.dev/badge/storage-local--first-black.svg?font=jetbrains-mono" alt="storage local-first" />
  <img src="https://shieldcn.dev/badge/UI-no%20framework-black.svg?font=jetbrains-mono&logo=typescript" alt="UI no framework" />
  <img src="https://shieldcn.dev/badge/PDF-hand--written-black.svg?font=jetbrains-mono" alt="PDF hand-written" />
  <img src="https://shieldcn.dev/badge/edge-Cloudflare-black.svg?font=jetbrains-mono&logo=cloudflare" alt="edge Cloudflare" />
</p>

<p align="center">
  <img src="docs/media/inline-edit.gif" width="100%" alt="Selecting a job title on the resume page and typing a new one, with the page updating while typing" />
</p>
<p align="center">
  <sub>Recorded in the editor at <a href="https://papertrail.cv/app">papertrail.cv/app</a>.</sub>
</p>

Papertrail turns an existing resume, or an empty page, into one you can edit, keep in several
versions, download and share. You can use it at [papertrail.cv](https://papertrail.cv) without
an account.

- Import a PDF, a Word file (`.docx`) or a JSON Resume file
- Click any text **on the page itself** to change it, and see how many pages the PDF will have
- Switch between six templates without changing the content
- Download a PDF with selectable text and embedded fonts, or a Word file, without a watermark
- Keep a draft per application, with up to 30 earlier versions each and recoverable deletes
- Share a read-only link to a fixed version, see how often it was opened and turn it off again
- Use the interface in English or Dutch

More detail is in [FEATURES.md](docs/FEATURES.md) and [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Usage

Press **New** in the editor to import a resume, open an example or start with an empty page.

Fill in the form on the left, or click a text on the page and type. Changes are saved in the
browser as you make them.

**Customize** holds the template, accent color, typeface, spacing, page size and margins. If the
resume runs past one page, **Fit to one page** lists the changes that would shorten it.

**Download PDF** saves the file. **Drafts** holds your other versions, the Word and JSON
downloads, backups and, once you are signed in, the share links.

## Privacy

**Your resume stays in your browser until you sign in.** Drafts are kept in `localStorage`
([local-draft-store.ts](src/storage/local-draft-store.ts)), and importing a file or making a PDF
also happens in the browser.

When you sign in with Google, GitHub or an emailed link, your drafts are synced to a Cloudflare D1
database. A share link stores a copy of the resume there, readable by anyone who has the link. For
each link, Papertrail logs the time and type of an action, the country and the referring site. It
does not log IP addresses ([shares.ts](worker/src/shares.ts)).

The hosted site counts page views and actions with [`@spoar/sdk`](https://www.npmjs.com/package/@spoar/sdk),
without cookies, page titles, resume content or share link tokens. You can turn it off on the
[privacy page](https://papertrail.cv/privacy), and Do Not Track and Global Privacy Control turn it
off too. Your own build sends nothing unless you set `VITE_RA_CONFIG`
([deployment.md](docs/deployment.md#analytics)).

## Development

You need Node.js 22.22.2 or newer in the 22 series, the version line CI uses, and pnpm 11.

```bash
pnpm install
pnpm dev            # the app on http://localhost:5173
pnpm test           # app tests, including the reference PDFs
pnpm build          # typecheck and production build to dist/
```

Sign-in, sync and share links also need the Worker. Put `APP_ORIGIN=http://localhost:5173` and the
credentials of at least one sign-in provider in `worker/.dev.vars`, as described in
[deployment.md](docs/deployment.md). Then run `pnpm build` once and start these next to `pnpm dev`:

```bash
pnpm exec wrangler d1 migrations apply papertrail --local --config worker/wrangler.jsonc
pnpm exec wrangler dev --config worker/wrangler.jsonc
```

All commands are in [ARCHITECTURE.md](docs/ARCHITECTURE.md), and [deployment.md](docs/deployment.md)
covers running your own copy.

<br/>

xxx,<br/>
[Remco Stoeten](https://remcostoeten.com)<br/>
<small>MIT</small>

PS: the bundled fonts have [their own license](src/assets/fonts/licenses/NOTICE.md).
