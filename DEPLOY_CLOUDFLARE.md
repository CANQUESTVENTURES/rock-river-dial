# Deploying Midwest Dial to Cloudflare Workers (test build)

The product name is Midwest Dial. The Worker name stays `rock-river-dial`.

Worker name: `rock-river-dial`. Static assets are served by Workers Assets, and the
SSR + `/api/*` routes run in the Worker. The test address is
`https://rock-river-dial.<your-account-subdomain>.workers.dev`.

This is a **test build**: every response carries `X-Robots-Tag: noindex, nofollow`
and `/robots.txt` disallows all crawlers. Remove those (see "Going public") before launch.

## Bindings and secrets

| Kind                                                 | Name                                            | Needed?                                                                                                   |
| ---------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| D1 database                                          | `rock-river-dial-db`                            | **No.** The radio stores prefs and heard shows in the browser (`localStorage`). Nothing reads a database. |
| KV / R2 / Durable Objects                            | none                                            | No                                                                                                        |
| Worker secrets                                       | none                                            | No                                                                                                        |
| Worker vars                                          | none                                            | No                                                                                                        |
| Deploy credential (your shell only, never committed) | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Only for non-interactive deploys. `npx wrangler login` works instead.                                     |

The old App Builder auth/Postgres scaffold and its migration were deleted, so there is nothing to apply.

If a database is added later, create it with `npx wrangler d1 create rock-river-dial-db`,
add the printed `d1_databases` block (binding `DB`, `migrations_dir: "migrations"`) to
`wrangler.jsonc`, and apply with
`npx wrangler d1 migrations apply rock-river-dial-db --remote`
(`--local` for local dev). D1 is SQLite, so write the schema as SQLite SQL.

## Deploy

```bash
npm install
npm run build                 # vite build + scripts/verify-dist.mjs (fails if Grok injection is present)
npm run build:store           # same build with uncleared acts excluded, for a store listing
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

## Checking channels before a deploy

```bash
npm run check:stations -- --write   # deep check; refreshes src/lib/station-health.json
```

Dead stations listed in `station-health.json` never appear in the app. After deploy the app also re-checks every
station through the Worker itself (bottom strip, cached 20 minutes in the browser), so anything the Cloudflare edge
cannot reach is hidden for that listener. Six stations use non-standard ports (`:8443`, `:8000`, `:7267`, `:9248`);
if the edge refuses them they simply disappear from the dial rather than playing silence.

## Test-build switch for fan uploads

The test build includes fan-uploaded acts whose rights are not cleared (Art Bell, Jean Shepherd, Bob and Ray, and the Jam
Electronic sets). To ship a build without them: `VITE_INCLUDE_UNCLEARED=false npm run build`. See `NOTES.md` for the list.

## Archive index

The archive.org acts (Art Bell, The Shadow, X Minus One, Dragnet, Lights Out, Bob and Ray, Jean Shepherd, Apollo) play from
`src/lib/archive-index.json`, bundled into the Worker. Refresh it with `node scripts/build-archive-index.mjs` (a few minutes; it
HEAD-checks every file) and commit the result. `NOTES.md` lists the rights status of each source.

## PWA

The app is installable (manifest, 192/512 and maskable icons, standalone, theme color) and has a service worker that
caches the app shell and fingerprinted assets only. `/api/*`, audio, and range requests are never cached.
Lock-screen and headset controls use the Media Session API (play/pause, previous/next station, now-playing metadata).
Regenerate icons with `node scripts/make-icons.mjs` after editing `public/favicon.svg`.

## Later: wrapping with Capacitor (iOS / Android)

Not part of this test build. What a wrap would need:

- Add `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`; build the web assets (`dist/client`) as `webDir`. The app is SSR on a Worker, so either
  point the shell at the deployed Worker URL (`server.url`) or pre-render a static shell and set `VITE_API_ORIGIN` for the API calls.
  Streams must keep going through `/api/air` (same-origin CORS for the analyser), so the native app needs network access to the Worker.
- iOS: enable the Audio, AirPlay, Picture in Picture background mode (`UIBackgroundModes: audio`) and set the `AVAudioSession` category to `playback`
  (e.g. via a small native plugin or `@capacitor-community/...` audio session plugin). WKWebView audio stops when locked unless that is set.
  Add `NSAppTransportSecurity` only if a non-https stream is ever played directly (today everything goes through the HTTPS proxy).
- Android: a foreground service with a media notification (for example `androidx.media3` MediaSession) so playback survives the screen turning off;
  declare `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and `POST_NOTIFICATIONS`.
  The web Media Session metadata only reaches the lock screen while the WebView is alive; a native media session is what keeps it.
- Replace the service worker inside the wrap (Capacitor serves files locally), keep the Media Session code, and use `@capacitor/app` for resume/pause.
- Store listing basics: privacy policy, per-store icons/splash (generate from `public/icon-512.png`), age rating, and confirmation that the streams'
  owners allow redistribution through a proxy in an app store.

## Known limits on Workers

- `/api/air` is a streaming proxy. Workers have no wall-clock limit while the client stays connected, but CPU time is only spent on piping bytes, which is small. A free-plan account is fine for light testing; heavy listening traffic is better on a paid plan.
- "Now playing" for archived shows and podcasts is cached per isolate (best effort). The title returned by the pick call is what the UI shows first.
- Scanner (Broadcastify) feeds were removed: Broadcastify returns an empty stream URL to anonymous requests.

## Going public (not part of this test)

1. Delete `public/_headers` and `public/robots.txt`, and the `X-Robots-Tag` lines in `src/server.ts`.
2. Add a custom domain under `routes` in `wrangler.jsonc`.
