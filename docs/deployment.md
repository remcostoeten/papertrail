# Deployment

Running your own Papertrail. The app itself is a static build; everything below is the
Cloudflare Worker in `worker/`, which serves it, runs the OAuth callbacks, stores server-side
sessions in D1, and exposes the authenticated draft and share APIs.

## Your own copy

`worker/wrangler.jsonc` is checked in with the values papertrail.cv deploys with. None of them are
secrets, but a fork has to replace them before its first deploy:

| Key                                        | Replace with                                                       |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `d1_databases[].database_id` (both blocks) | The ID `wrangler d1 create papertrail` prints                      |
| `env.production.routes`                    | Your own custom domains, or remove them to deploy to `workers.dev` |
| `env.production.vars.APP_ORIGIN`           | Your canonical origin                                              |
| `env.production.vars.REDIRECT_HOST`        | Your secondary hosts, or remove it                                 |
| `env.production.vars.GOOGLE_CLIENT_ID`     | Your Google client ID, or remove it and set it as a secret below   |

Analytics is off unless `VITE_RA_CONFIG` is set at build time; see [Analytics](#analytics).

## OAuth clients

Create the OAuth clients with these redirect URIs. Google's predates the second provider, which
is why the paths differ:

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

Only providers with credentials configured are offered in the sign-in menu, which the app builds
from `/api/auth/providers`.

## Email sign-in

Mail goes out through [Resend](https://resend.com) over plain HTTP: one POST, no SDK. Its free
tier is 3,000 messages a month and 100 a day, which is what this is sized for. Verify the sending
domain there first (it hands you the SPF/DKIM/DMARC records; on Cloudflare DNS they are three
entries), then set both secrets. `EMAIL_FROM` must be on that verified domain, and email sign-in is
offered only when both are present:

```sh
wrangler secret put RESEND_API_KEY --config worker/wrangler.jsonc
wrangler secret put EMAIL_FROM --config worker/wrangler.jsonc   # "Papertrail <no-reply@your-domain>"
```

## Database

Create the D1 database, put its generated ID in `worker/wrangler.jsonc`, set `APP_ORIGIN` to the
deployed app origin, and apply the migrations:

```sh
wrangler d1 create papertrail
wrangler d1 migrations apply papertrail --remote --config worker/wrangler.jsonc
pnpm build:worker
```

Schema changes go in `worker/migrations/`. A deploy without `wrangler d1 migrations apply` breaks
both share links and ordinary sync.

In development, `worker/.dev.vars` pins `APP_ORIGIN=http://localhost:5173`, which is why the Vite
port is `strictPort`: a drifted port makes every authenticated write 403 and sync degrade
silently.

## Domains

Three custom domains are attached, and exactly one is canonical. `APP_ORIGIN` names the
canonical one; `REDIRECT_HOST` lists the others, comma-separated, and every request to one of them
is 301'd to `APP_ORIGIN` with path and query intact. Plain `http://` on the canonical host is
301'd to `https://` and every response carries HSTS once `APP_ORIGIN` is an `https:` origin. That redirect needs `assets.run_worker_first: true` — without it the assets
binding answers static paths on the redirected host directly and the Worker is never invoked.

Today `APP_ORIGIN` is `https://papertrail.cv` and `REDIRECT_HOST` is
`resume-creator.remcostoeten.nl,www.papertrail.cv`.

**Changing which one is canonical is swapping those two values — but not before the new one's
callback URL is registered.** `redirect_uri` is derived from `APP_ORIGIN`, so the moment it flips,
Google sign-in goes to `<new origin>/api/auth/callback`; until that exact URI is on the OAuth
client, sign-in fails with `redirect_uri_mismatch`, and because the other host now redirects there
is no host left where it still works. The `papertrail` client currently authorizes the callback on
all four of localhost:8787, localhost:5173, resume-creator and papertrail.cv, so both production
hosts are already covered. Session cookies are host-scoped, so a flip signs everyone out.

## Analytics

Every hosted page reports through [`@spoar/sdk`](https://www.npmjs.com/package/@spoar/sdk) to a
self-hosted [Spoar](https://docs.analytics.remcostoeten.nl) API: pageviews, web vitals, scroll
depth, time on page, uncaught errors, outbound clicks and named product events such as a PDF export
or an import. No resume content is ever sent: no page sends its title, and the share viewer reports
its path as `/s` rather than `/s/<token>`, so a share token never reaches the analytics database.
`/privacy` lists what is collected and carries a switch that turns it off; `Do Not Track` and
Global Privacy Control turn it off with no action.

The browser posts to `/_ra` on the app's own origin, and the Worker forwards each batch to the API
at `https://api.analytics.remcostoeten.nl` with the project's secret key. Creating a project in the
Spoar dashboard gives both keys:

| Setting          | Where                                  | Does                                                                  |
| ---------------- | -------------------------------------- | --------------------------------------------------------------------- |
| `VITE_RA_CONFIG` | `.env.production.local`, read at build | `{"project":"<id>","key":"pk_...","endpoint":"/_ra"}`; the public key |
| `RA_SECRET`      | `wrangler secret put RA_SECRET`        | The `sk_...` key the Worker adds when forwarding                      |

Without `VITE_RA_CONFIG` nothing is loaded or sent, which is the state of `pnpm dev`. To report
from a dev build, put the variable in `.env.local` and `RA_SECRET` in `worker/.dev.vars`; Vite
proxies `/_ra` to the Worker on `:8787`. Opening any page with `?ra=debug` logs each event to the
console. The SDK is absent from `pnpm build:single` entirely: the portable file is opened off disk
and has nothing to reach.
