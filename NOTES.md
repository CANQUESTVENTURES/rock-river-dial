# Rock River Dial

See `CONVERSATION.md` for the original build thread. This file is how the radio works today.

A phone-first retro radio for the Rock River stateline: Beloit, Rock County, Rockford, plus the Chicago, Milwaukee, and Madison signals that reach that dial. Everything else is an internet station, labeled as such. It runs on Cloudflare Workers (static assets + SSR + a streaming proxy) and installs as a PWA.

## Run it

```bash
npm install
npm run dev            # Vite + workerd on :8080
npm run build          # Worker + assets in dist/
npx wrangler dev --port 8787   # run the built Worker
npm run check:stations # health-check every channel (see below)
npm run lint && npm run typecheck && npm test
```

Deploy steps are in `DEPLOY_CLOUDFLARE.md`. `@tanstack/react-start` must stay at 1.168.60 or newer.

## What is on screen

One screen, no other routes. Top to bottom: header (install, hiss reduction, power), the dial with a live spectrum behind the scale, the LED readout with station info and now-playing, band switch and seek, volume, then category buttons and the station list.

Seven category tabs in a 4-column grid (two rows of at least 44px buttons): News, Music, Sports, World, Pods, Jam Bands, Archive. The search field is the eighth cell of that grid: it fills the cell the tabs leave over and widens to a full row while you type. The search field is a genre search with auto-suggest: focus it empty and it offers genre chips (rock, classic rock, country, jazz, talk, sports, news, hip-hop, classical, oldies, jam, old-time radio, comedy); typing narrows the chips and also matches station names, call letters, frequency, and city (plus shows you have heard). Picking a genre lists Local first (Rockford, Beloit, Janesville, Rock River area), then the other stations (dial stations before internet streams), then matching Jam Bands and Archive acts. Every station and act carries `genres` in `src/lib/stations.ts`; the genre tree (rock includes classic rock, alternative, indie, metal, jam) lives in `src/lib/genres.ts`, and `local: true` marks local stations (currently WGFB B103 and WRTB The Bull). Enter picks a name or call-letter match, else the best genre.

**Jam Bands** is the live-show tab: Phish, Grateful Dead, King Gizzard & the Lizard Wizard. Each has a year/month picker, random shuffle and a Heard memory. They come from the Live Music Archive through Relisten (archive.org audio); these are taper recordings the bands allow. No other bands are planned.

**Archive** is spoken word and non-music audio, with sub-chips (Talk, Old-Time Radio, Comedy, Space): Prairie Home Companion, Art Bell (Coast to Coast AM / Dreamland), The Shadow, X Minus One, Dragnet, Lights Out, Bob and Ray, Jean Shepherd, and NASA Apollo mission highlight reels. A tab with no answering station is hidden. World and Pods are split into place chips (also hidden when empty).

The visualizer lives only on this screen: a full-screen stage canvas behind the cabinet, a spectrum inside the dial, and a cabinet/LED/needle glow that follows the bass. Nothing else draws audio.

Removed on purpose: the jam / sequencer mode, drum lanes, full-screen visualizers, the old fluid/liquid surfaces, the Boutique/Web/States categories, and the Broadcastify scanner feeds (Broadcastify now returns an empty stream URL to anonymous requests; they can come back if someone licenses the Broadcastify API).

## Audio and the visualizer

One graph for the whole radio, in `src/lib/radio-engine.ts`:

`HTMLAudioElement` → media gain → highshelf (hiss cut) → program gain → analyser (FFT 2048, smoothing 0.35, -88..-14 dB) → master gain (volume) → speakers.

Streams are played through `/api/air`, which proxies them from the same origin (and sends CORS headers) so `createMediaElementSource` is never tainted and the analyser sees real samples. Hiss is a looping noise buffer mixed in between stations and also feeds the analyser, so seeking visibly "crackles".

`src/lib/spectrum.ts` turns the FFT into 48 log-spaced bands (38 Hz to 15 kHz) with per-band auto gain, treble tilt, fast attack / slow release, peak hold, a bass envelope, and beat detection from low-end spectral flux. `src/components/visualizer.tsx` draws it; `src/lib/use-pulse.ts` writes `--pulse` / `--hue` onto the cabinet. Under `prefers-reduced-motion` the rings and trails are off and the response is damped.

Live radio is chunked. Finite files (Phish, Dead, Prairie Home, podcast episodes) forward `Range` and answer `206`. A short silent WAV loops during unlock so iOS keeps the audio session between the tap and the real file.

## Channels and health

`npm run check:stations` reads real audio bytes from every station, feed, and archive (sniffing MP3/AAC/Ogg headers), retries, and exits 1 if anything is dead. `-- --write` refreshes `src/lib/station-health.json`; the app never shows stations listed there. At runtime the bottom strip re-checks everything through the proxy (the same path playback uses), keeps the result in `localStorage` for 20 minutes, and hides whatever does not answer.

Podcasts are RSS: the latest enclosure plays. Prairie Home (Archive tab) comes from the public-radio archive, Saturdays 1996 to 2016. Phish and the Dead come from Relisten. Heard shows are kept in `localStorage` under `rock-river-heard`, capped at 36.

## Archive sources and rights

The archive.org acts are listed in `src/lib/archive-index.json` (rebuild with `node scripts/build-archive-index.mjs`, which reads archive.org item metadata and HEAD-checks every file). Tracks stream through `/api/air` and the track URL allowlist is `https://archive.org/download/` (plus `https://phish.in/blob/` for Relisten). Each episode has a stable `ref` so Heard survives an index rebuild.

| Act                                          | Source items                                                                                                                             | Status                                                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Shadow, X Minus One, Dragnet, Lights Out | archive.org old-time-radio collections (Old Time Radio Researchers "Single Episodes" items, plus a Shadow and a Lights Out archive item) | Old-time radio broadcasts widely treated as public domain. The OTRR packagings carry Creative Commons NC licenses. Private test: fine. Confirm before launch. |
| NASA Apollo                                  | NASA "Apollo N Highlights" audio reels on archive.org (Apollo 7 to 17)                                                                   | Public domain (NASA).                                                                                                                                         |
| Art Bell (Coast to Coast AM, Dreamland)      | Fan uploads on archive.org                                                                                                               | **Copyright belongs to Premiere Networks.** Fine for a private test; needs a rights review before any public launch.                                          |
| Jean Shepherd                                | Fan uploads on archive.org (WOR broadcasts)                                                                                              | **Fan uploads. Rights unclear; needs rights review before any public launch.**                                                                                |
| Bob and Ray                                  | Fan uploads on archive.org                                                                                                               | **Fan uploads. Rights unclear; needs rights review before any public launch.**                                                                                |
| Prairie Home Companion                       | public-radio.org archive                                                                                                                 | Rights belong to the producers. Same caution before launch.                                                                                                   |
| Phish, Grateful Dead, King Gizzard           | Live Music Archive taper recordings via Relisten                                                                                         | Bands allow non-commercial taping and trading. Check the terms before public launch.                                                                          |

Health: `npm run check:stations` samples four random episodes of each archive.org act and reads audio bytes; an act with no answering sample is hidden. At play time a pick that fails is skipped for another episode.

## PWA and lock screen

`public/manifest.webmanifest` + icons (regenerate with `node scripts/make-icons.mjs` after changing `public/favicon.svg`). `public/sw.js` caches only the app shell and fingerprinted build files. It never touches `/api/`, audio, or range requests. `src/lib/media-session.ts` sets the Media Session metadata (now-playing title, station, artwork) and wires play/pause and previous/next to power and seek.

## Files that are the radio

| Path                                                   | Role                                                   |
| ------------------------------------------------------ | ------------------------------------------------------ |
| `src/routes/index.tsx`                                 | Page state: power, tuning, prefs, live set, tape picks |
| `src/components/radio-face.tsx`                        | Cabinet layout and controls                            |
| `src/components/dial.tsx`                              | Tuner dial (pointer + keyboard)                        |
| `src/components/station-sheet.tsx`, `show-browser.tsx` | Station list, archive show picker                      |
| `src/components/visualizer.tsx`                        | Stage and dial spectrum canvases                       |
| `src/lib/radio-engine.ts`                              | Audio graph, play, seek, tape queue                    |
| `src/lib/spectrum.ts`                                  | FFT analysis, peaks, bass, beat                        |
| `src/lib/stations.ts`                                  | Every station, category, and place                     |
| `src/lib/link-check.ts`, `health.ts`                   | Probes (quick and deep) and the client check           |
| `src/lib/tapes.ts`, `heard.ts`, `now-playing.ts`       | Archives, heard memory, cue lookup                     |
| `src/routes/api/*`                                     | `air` proxy, `links`, `shows`, `pick`, `now`           |
| `src/server.ts`                                        | Worker entry (adds `X-Robots-Tag`)                     |

## Things that will confuse a listener if forgotten

- Bears and Sox are one station (ESPN 1000). Cubs on 104.3 and 670 The Score are one broadcast. Packers on 95.7 is music until Sunday.
- Archive and Jam Band acts are picked by year and month inside each entry; plays stay under Heard.
- Search (magnifier next to the tabs) matches name, call letters, frequency, city and format, plus shows you have heard. Enter or a tap tunes the top result.
- A few podcast feeds time out on the first probe and recover on the retry.
- Some streams use non-standard ports or plain http; the proxy fetches them server-side, and the link check hides any the Worker cannot reach.
