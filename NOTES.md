# Midwest Dial

See `CONVERSATION.md` for the original build thread. This file is how the radio works today.

A phone-first retro radio. The app name is Midwest Dial. Rock River (Rockford, Beloit, Janesville) is one city inside it, with the Quad Cities, Des Moines, Madison, Minneapolis–St. Paul, and Chicago. Jam, Archive, Scripture, World, Pods, and internet stations stay shared. Each city's own stations follow the city chosen on the start screen (remembered in `localStorage` as `midwest-dial-city`) and can be changed from the header. It runs on Cloudflare Workers (static assets + SSR + a streaming proxy) and installs as a PWA.

City anchors the dial retunes to: Rock River 97.5, Quad Cities 90.3, Des Moines 93.3, Madison 89.9, Twin Cities 91.1, Chicago 91.5. A station's `market` is its city; stations with no market are shared. `local: true` is still set on the Rock River list.

## My Stations

The Mine button saves stations in this browser only (`midwest-dial-mine`): a name, a stream URL or an archive.org item or collection link, an optional genre, and an optional emoji or https icon. Saving asks `/api/check-stream` to confirm the address returns audio. The listener is responsible for having the rights to anything they add. These stations are marked "user added", included in search, and are not a built-in list.

## Load screen and house cards

Every launch opens on a title screen: a large MIDWEST DIAL wordmark, then a short line, then six equal city buttons in one column on the left and a larger round dial on the right, inside their own framed panel, with a faint line map of the selected area behind the buttons and dial. The map fades to the next city when the dial moves. Cities are listed A to Z, and Web Archive is last. A city plays only its own stations. Web Archive is where the internet, jam, archive, and scripture categories live, and it keeps the current city's ads. The small ad row sits at the bottom of the screen. On that screen the top ad rows use a pink outline and the bottom row a blue one. The pointer aims at the selected city's label and only rests on those six angles. Drag, the wheel, or the arrow keys turn it like a knob: the needle follows the finger and clicks through the six cities in order, then snaps to one of them. Tapping a city only selects it. Launch, in the center of the dial, opens that city's player. A detent tick plays only when audio is already running, and phones that support it get a 10ms buzz. On a first visit with no saved home city, the page asks the browser for location immediately (or on the first tap, if the browser will not show the prompt until a gesture). A successful fix always picks the nearest of the six cities, stores it in `midwest-dial-home`, and shows "Home set to <City>". The "Start here" glow and the dimmed dial appear only when location is denied, unavailable, or times out after about 8 seconds. About stays usable. Set Home, Classifieds, and About sit in one row under the wordmark. Set Home opens a small box with Use my location and a ZIP, then folds away. It stays available later to change the city. The Classifieds control says Classifieds, with no sample lines. Under the dial, the ad boxes are two shorter spots, one larger full-width spot, then three taller spots side by side. The link progress bar stays along the bottom while stations answer. Home, in the player header, comes back to this screen. The player header reads MIDWEST DIAL, with the city name under it, and About sits at the bottom-right corner.

There is no sound button. The first tap on play, the tuner, or a city unlocks audio so the browser will allow the radio to play. `/audio/intro-sting.mp3` (`INTRO_SRC` in `src/lib/app-meta.ts`) is unused; the file is not in the repo.

Visualizer, in the header, leaves the audio running. A bar at the top has the station and play/pause, the visualizer fills the screen under it, and one ad spot sits at the bottom. Radio, or Escape, brings the dial back. The heart opens Favorites, the stations saved in this browser. Choosing a station closes the list that was open. Lock-screen controls stay with the audio.

Classifieds (`/classifieds`) is a fixed newsprint page, linked from the title-screen banner, the radio header, and the page link bar. Placeholder ads are tagged by city in `src/lib/classifieds.ts`. The page shows only the saved home city, or the city selected on the dial if no home is saved. If neither is set, it asks for location and otherwise shows a prompt to set a home city. It does not list the other cities. The title is that city name plus Classifieds. The title-screen control says Classifieds, with no sample lines. About is one page with no section tabs: intro, credits, sources, the classifieds program, and the contact form. Contact uses `CONTACT_ADS_EMAIL` (`advertise@midwestdial.com`) for classifieds and ads. The form posts to `/api/contact`, which checks the fields and logs the note until a KV or D1 binding exists. It does not send mail. Three rows each hold one large outlined spot (featured on the left, display on the right, spotlight on the left) and smaller outlined line ads fill the rest. Tap More or swipe to rotate the placeholder lines. Place an ad explains that pricing is TBD and does not take payment or a submission. The page does not scroll on a phone.

`src/lib/sponsors.ts` holds house placeholders (no ad network). Set `SPONSORS.enabled` to false and every slot goes away. Each empty slot is an outlined box labeled "Ad space" with its pixel size. Tapping one opens an in-place card (`AdInfoBox`) and does not change the page. On the title screen, under the dial, two shorter boxes sit side by side (Tonight follows the selected city), a larger full-width box sits under them, and three taller boxes sit side by side at the bottom. For Quad Cities the top pair is two equal large tiles, Whitey's Ice Cream on the left and Hungry Hobo on the right, then Cantrell's Towing full width, then three smaller white tiles: Frank's Pizza, Powell's Barber Shop, and Habaneros. Frank's mark is a redrawn vector of the Club Napoli sign (pizza tab, script, navy and red lines) on a plain white field. On the Quad Cities player the header row is four equal tiles: Maid-Rite, MC Customs, then two open Ad space spots. Other cities keep the outline header and daypart or tab spot. The visualizer and link spots stay outlines. Every other spot stays an outline. The radio header, daypart card, open tab, visualizer, and link bar use smaller outline boxes. Slots stay in the page flow: they never cover the player and never interrupt audio. The daypart card hides while a tab is open.

## Icons and store kit

The mark is `public/favicon.svg`. `node scripts/make-icons.mjs` writes the PNG sizes, maskable icons, and splash images. Store listing copy and screenshot sizes are in `store-kit/listing.md`. `npm run build:store` builds with uncleared acts left out (`VITE_INCLUDE_UNCLEARED=false` and `INCLUDE_UNCLEARED=false`). The ordinary `npm run build` keeps them for the test build.

Skipped because no working public stream could be tied to the station: WXLP 96.9 The Eagle (Quad Cities; candidate mounts 404), KBQB (iHeart lists that call in Chico, California, not the Quad Cities), KBOB (iHeart lists that call in Hutchinson, Kansas). KFMG's MP3 mount returned HTML; the Ogg mount is the one in the app. WGSL has no separate public stream, and the EWTN classics URL did not return audio.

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

Eight category tabs in a 4-column grid (two rows of at least 44px buttons): News, Music, Sports, World, Pods, Jam, Archive, Scripture. The search field is its own full-width line directly under those two rows, always visible. It is a genre search with auto-suggest: focus it empty and it offers genre chips (rock, classic rock, country, jazz, talk, sports, news, hip-hop, classical, oldies, jam, old-time radio, comedy); typing narrows the chips and also matches station names, call letters, frequency, and city (plus shows you have heard). Picking a genre lists Local first (Rockford, Beloit, Janesville, Rock River area), then the other stations (dial stations before internet streams), then matching shows and texts. Every station and act carries `genres` in `src/lib/stations.ts`; the genre tree (rock includes classic rock, alternative, indie, metal; religious includes gospel, christian, and scripture) lives in `src/lib/genres.ts`, and `local: true` marks local stations. Enter picks a name or call-letter match, else the best genre.

**Jam** is the live-show tab, with four sub-chips (Jam Bands opens first): **Jam Bands** (Phish, Grateful Dead, King Gizzard & the Lizard Wizard, Ween, Papadosio), **Indie Bands** (Animal Collective, My Morning Jacket, Mogwai, Built to Spill, Low, Andrew Bird, The Decemberists, Spoon), **More Jam** (The Disco Biscuits, Sound Tribe Sector 9, Lotus, Particle, EOTO, Big Gigantic, String Cheese Incident, moe., Umphrey's McGee, Widespread Panic, Yonder Mountain String Band, Leftover Salmon, Railroad Earth, Keller Williams, Dark Star Orchestra, Tea Leaf Green, Ratdog), and **Electronic** (Eric Prydz, Tipper, Ott, Desert Dwellers: test-build fan uploads, see the rights table). Each act has a year/month picker, random shuffle and a Heard memory. The bands are Live Music Archive (etree) taper recordings: most come through Relisten; Low, Particle, EOTO and Big Gigantic are not on Relisten, so their shows are listed in `archive-index.json` from the etree collections and their tracks are read from archive.org when a show is played. Sets without a date (several Electronic sets) are listed under an "Other" year chip.

Not offered: Gov't Mule and Medeski Martin & Wood have no items in the Live Music Archive, and Shpongle has no legitimate free source of full live sets (the Live Music Archive has none), so none of the three is in the app.

**Archive** is spoken word and non-music audio, with sub-chips (Talk, Old-Time Radio, Comedy, Space): Prairie Home Companion, Art Bell (Coast to Coast AM / Dreamland), The Shadow, X Minus One, Dragnet, Lights Out, Bob and Ray, Jean Shepherd, and NASA Apollo mission highlight reels. A tab with no answering station is hidden. World and Pods are split into place chips (also hidden when empty).

**Scripture** is its own tab, with two sub-chips. **Texts** (opens first) holds the LibriVox recordings (public domain): the King James Bible (66 books in order, picked by testament, book, then section), the Quran (Pickthall), Bhagavad Gita (Arnold), Tao Te Ching, Dhammapada, and the Book of Mormon (by book). A text is never shuffled: you pick a section (or "Play from the start") and it plays on in order to the end, with the now-playing line following the section. **Stations** holds the religious streams: local WQFL 100.9 Air1 (Rockford), WILV 91.1 K-LOVE and WLUV 1520 VCY America (Loves Park), Moody Radio Chicago WMBI 90.1, plus CBN Southern Gospel, CBN Contemporary Christian, and Bott Radio. WQFL, WILV, and WLUV play the national network feed their local station carries. Nothing religious is left on the other tabs (WNIJ is public radio and stays in News).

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

| Act                                                                                      | Source items                                                                                                                             | Status                                                                                                                                                        |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Shadow, X Minus One, Dragnet, Lights Out                                             | archive.org old-time-radio collections (Old Time Radio Researchers "Single Episodes" items, plus a Shadow and a Lights Out archive item) | Old-time radio broadcasts widely treated as public domain. The OTRR packagings carry Creative Commons NC licenses. Private test: fine. Confirm before launch. |
| NASA Apollo                                                                              | NASA "Apollo N Highlights" audio reels on archive.org (Apollo 7 to 17)                                                                   | Public domain (NASA).                                                                                                                                         |
| Art Bell (Coast to Coast AM, Dreamland)                                                  | Fan uploads on archive.org                                                                                                               | **UNCLEARED. Copyright belongs to Premiere Networks.** Fine for a private test; needs a rights review before any public launch.                               |
| Jean Shepherd                                                                            | Fan uploads on archive.org (WOR broadcasts)                                                                                              | **UNCLEARED. Fan uploads, rights unclear.** Remove or clear before any public launch.                                                                         |
| Bob and Ray                                                                              | Fan uploads on archive.org                                                                                                               | **UNCLEARED. Fan uploads, rights unclear.** Remove or clear before any public launch.                                                                         |
| Eric Prydz, Tipper, Ott, Desert Dwellers (Jam, Electronic)                               | Fan-uploaded sets and radio mixes on archive.org (mediatype audio, not etree)                                                            | **UNCLEARED. Test build only.** Fan uploads of artists' and broadcasters' sets with no stated permission. Remove before any public launch.                    |
| Prairie Home Companion                                                                   | public-radio.org archive                                                                                                                 | Rights belong to the producers. Same caution before launch.                                                                                                   |
| Every other Jam band (Phish, Grateful Dead, King Gizzard, Ween, indie and More Jam acts) | Live Music Archive taper recordings via Relisten, or etree collections on archive.org (Low, Particle, EOTO, Big Gigantic)                | Bands allow non-commercial taping and trading. Check the terms before public launch.                                                                          |

| Scripture (King James Bible, Quran, Bhagavad Gita, Tao Te Ching, Dhammapada, Book of Mormon) | LibriVox recordings on archive.org (`bible_kjv_complete_2001_librivox` and five other items) | Public domain (LibriVox releases its recordings into the public domain; the underlying translations are public domain). |

**One switch for the uncleared acts.** `src/lib/flags.ts` defines `INCLUDE_UNCLEARED` (on in the test build). `UNCLEARED_ACTS` in `src/lib/acts.ts` lists Art Bell, Jean Shepherd, Bob and Ray, Eric Prydz, Tipper, Ott and Desert Dwellers. Build with `VITE_INCLUDE_UNCLEARED=false npm run build` (scripts: `INCLUDE_UNCLEARED=false`) and those acts leave the lists, search, genres, the API, and the station check together. Their entries stay in `archive-index.json` as metadata only (no audio is stored); strip them from the index before launch if you want them out of the bundle entirely.

Health: `npm run check:stations` samples random shows or episodes of every act and reads audio bytes (for scripture: the first, middle and last section); an act with no answering sample is hidden. The runtime check in the browser probes radio stations and feeds only; picked acts are trusted from the snapshot and a pick that fails is skipped for another episode.

## Local stations (Rockford, Beloit, Janesville, Rock River area)

Local stations are flagged `local: true` and listed first in genre results. Verified streams (deep check passes): WZOK 97ZOK, WKGL 96.7 The Eagle, WXXQ Q98.5 (Townsquare, Rockford); WXRX 104.9 The X, WXRX-HD2 100 FM, WNTA 1330, WRTB 95.3 The Bull, WGFB B103 (Mid-West Family/Long Nine, StreamTheWorld); WROK 1440; WNIJ 89.5 and WNIU 90.5 (Northern Public Radio); WJVL 99.9, WCLO 1230/92.7, WBEL The Beat 1380, WGEZ 1490, WWHG 105.9 The Hog, WQLF Big Rock 102.1, WFPS Kickin' Country K92, WFRL 1570 (Freeport), WBGR Big FM 93.7 and WEKZ 1260 (Monroe) (Big Radio, aiir and SecureNet streams); WSJY 107.3 (Fort Atkinson, on the Rock River). WNIU shares 90.5 with WPR Music (Madison) on the dial, so it is a web entry labelled 90.5 FM.

Christian stations live on the Scripture tab, not here: **WQFL 100.9 Air1** (Rockford), **WILV 91.1 K-LOVE** and **WLUV 1520 VCY America** (Loves Park) are local and play the national network feed that station carries. Moody Radio Chicago, CBN, and Bott Radio are on the same tab and are not marked local.

Looked for and not added: **WCLO's SecureNet URL** (`ice24.securenetsystems.net/WCLO`) returns 403 without a session, so the aiir stream from the Big Radio player is used instead. **WFEN 88.3** (only an unidentified "No Name" stream tagged Wisconsin turned up), **Power 106.3 WYRB** (an unlabelled cdnstream URL whose owner I could not confirm), **WGSL** (no separate public stream; Loves Park Christian radio is WILV and WLUV), **EWTN** (the public classics URL did not return audio), **WSEY 95.7 Sky, WYOT 102.3 Coyote, WBCR** (no public stream found; Beloit College's WBCR has left the air), and **WDKB 94.9 DeKalb** (works, but DeKalb is outside the Rockford/Rock River area).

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
