# Deploying Rock River Dial to Cloudflare Workers (test build)

Worker name: `rock-river-dial`. Static assets are served by Workers Assets, and the
SSR + `/api/*` routes run in the Worker. The test address is
`https://rock-river-dial.<your-account-subdomain>.workers.dev`.

This is a **test build**: every response carries `X-Robots-Tag: noindex, nofollow`
and `/robots.txt` disallows all crawlers. Remove those (see "Going public") before launch.

## Bindings and secrets

| Kind | Name | Needed? |
|---|---|---|
| D1 database | `rock-river-dial-db` | **No.** The radio stores prefs and heard shows in the browser (`localStorage`). Nothing reads a database. |
| KV / R2 / Durable Objects | none | No |
| Worker secrets | none | No |
| Worker vars | none | No |
| Deploy credential (your shell only, never committed) | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Only for non-interactive deploys. `npx wrangler login` works instead. |

`migrations/auth/0001_auth.sql` is the old App Builder Better Auth schema (Postgres).
No route imports it, so it is not applied anywhere. Do not create a D1 database for this build.

If a database is added later, create it with `npx wrangler d1 create rock-river-dial-db`,
add the printed `d1_databases` block (binding `DB`, `migrations_dir: "migrations"`) to
`wrangler.jsonc`, and apply with
`npx wrangler d1 migrations apply rock-river-dial-db --remote`
(`--local` for local dev). D1 is SQLite, so the Postgres SQL above would need porting first.

## Deploy

```bash
npm install
npm run build                 # vite build + scripts/verify-dist.mjs (fails if Grok injection is present)
npx wrangler login            # or: export CLOUDFLARE_API_TOKEN=... (value from your own dashboard)
npx wrangler deploy
```

`npm run build` writes `dist/client` (static assets) and `dist/server` (Worker) and a
redirect so `npx wrangler deploy` picks up the generated config. Always build before deploying.
`npm run deploy` runs build + deploy in one go.

Check what would ship without uploading: `npx wrangler deploy --dry-run`.

## Run it locally on the Workers runtime

```bash
npm run build
npx wrangler dev --port 8787 --ip 127.0.0.1    # http://127.0.0.1:8787
```

`npm run dev` (Vite, port 8080) also runs the Worker code through workerd via the Cloudflare Vite plugin.

## What was ported

- `nitro` (Vercel preset) replaced by `@cloudflare/vite-plugin`; `wrangler.jsonc` sets `main: src/server.ts`, `compatibility_date`, and `nodejs_compat`.
- `src/server.ts` wraps the TanStack Start handler to add `X-Robots-Tag`; `public/_headers` adds it to static assets.
- `server/middleware/grok-pwa.ts` (Nitro middleware) and the Grok PWA head injector are gone from the build. No `grok.com/.../extensions.js`, no "Created with Grok" pill, no `grok:app_id` metas. `scripts/verify-dist.mjs` enforces that on every build.
- Manifest and icon are static files (`public/manifest.webmanifest`, `public/icon-180.png`) instead of dynamic `/__grok/*` routes.
- Tape tokens (Phish, Dead, Prairie Home) are now self-contained instead of held in isolate memory, because Workers can serve the pick request and the audio request from different isolates. Each track URL is re-checked against an allowlist at play time.
- Podcast `decode()` HTML-entity bug fixed; the stream/feed user-agent no longer contains `+https://grok.com` (CBC rejected it).

## Known limits on Workers

- `/api/air` is a streaming proxy. Workers have no wall-clock limit while the client stays connected, but CPU time is only spent on piping bytes, which is small. A free-plan account is fine for light testing; heavy listening traffic is better on a paid plan.
- "Now playing" for archived shows and podcasts is cached per isolate (best effort). The title returned by the pick call is what the UI shows first.
- Scanner (Broadcastify) feeds currently do not work. See `NOTES.md` / the PR description.

## Going public (not part of this test)

1. Delete `public/_headers` and `public/robots.txt`, and the `X-Robots-Tag` lines in `src/server.ts`.
2. Add a custom domain under `routes` in `wrangler.jsonc`.
