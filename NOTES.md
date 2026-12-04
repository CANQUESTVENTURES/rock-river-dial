# Rock River Dial

See `CONVERSATION.md` for the build thread, request by request. This file is how the radio works.

A phone-first radio for the Rock River stateline. Beloit, Rock County, Rockford, and the Chicago, Milwaukee, and Madison signals that actually reach that dial. Everything else is an internet station, labeled as such.

The cabinet is the product. Six categories, a real tuner, and streams that are proxied through this app so the browser can play them. There is no jam mode, no drum machine, and no full-screen visualizer. Those were built and then removed on purpose.

## Run it

```bash
npm install
npm run dev
```

Opens on port 8080. `npm run build` produces the Cloudflare Workers bundle in `dist/`. `@tanstack/react-start` must stay at 1.168.60 or newer. The app runs on Cloudflare Workers with static assets (no database, no secrets); see `DEPLOY_CLOUDFLARE.md` for local `wrangler dev` and deploy steps.

## How a listener uses it

The radio opens immediately. A strip along the bottom ("Linking the dial") checks every station in the background and then drops the ones that do not answer. The phone's volume is the volume. There is no knob.

Six categories, in this order: News, Music, Sports, World, Pods, Scan.

World and Pods are split into place chips. Nothing in those two lists shows until a chip is tapped.

**Prairie Home Companion** is Pods, then the Drama chip. The button says Prairie Home and Shows. The archive is Saturday episodes from 1996 through 2016. Years outside that range are not offered. Tap the row to open years and months. Shows already heard are marked, and a Heard strip at the top of the list replays them. Heard shows are kept in `localStorage` under `rock-river-heard`, capped at 36.

Phish and the Grateful Dead live under Music. Same year / month / heard browser. Recordings come from Relisten. Prairie Home comes from the public-radio.org archive.

Scan is live public-safety audio (Broadcastify), played as HLS beside the station graph, not through the station proxy. Rockton, Roscoe, and Beloit first, then five high-crime US cities.

## Sports, one button per broadcast

These share a transmitter. They are not separate stations, and the list does not pretend they are.

| Button | What is actually playing |
|---|---|
| Bears · Sox | ESPN 1000, WMVP. Bears in the fall, White Sox in the summer, sports talk otherwise. On the AM dial at 1000. |
| Cubs | 104.3 The Score, WSCR. Cubs and Bulls. Also on the AM dial at 670 as "670 The Score", which is the same audio and is not listed again under Sports. |
| Vikings | 100.3 KFAN, Minneapolis. Paul Allen and Pete Bercich. Internet station. |
| Packers | 95.7 Big FM, WRIT, Milwaukee flagship. Wayne Larrivee and Larry McCarren. '80s and '90s until game day. Internet station. |
| Fox 920 | WOKY, Milwaukee sports talk. Simulcasts the Packers on game day. It is not the flagship, and on a weekday it is a different station. |
| talkSPORT | London. Football, boxing, cricket. |
| ABC Sport | Australia. Cricket, Aussie rules, rugby league, football. |
| RMC | Paris. French sports and talk. |

101.5 WIBA is under Music. It is Madison classic rock. It carries the Packers on Sunday only.

620 WTMJ is News. It is Milwaukee news and Brewers baseball. It has not been the Packers flagship since the rights moved to iHeart.

## The dial

About twenty stations sit on the FM and AM tuner: Madison and Rockford FMs that cover Beloit, plus the Chicago and Milwaukee AMs that reach the stateline (WTMJ 620, The Score 670, WGN 720, ESPN 1000, and the FM simulcast of The Score at 104.3). Sliding the dial seeks. Dots on the scale are stations. Internet-only stations are `web: true` and do not lock the needle.

Prefs (band, frequency, volume, hiss, leftover color values) live in `localStorage` under `rock-river-dial`.

## How the audio works

One graph for the whole radio, in `src/lib/radio-engine.ts`:

`HTMLAudioElement` → media gain → highshelf (hiss cut) → program gain → analyser → master (0.85) → speakers.

Analog hiss is a looping noise buffer through a bandpass, mixed in while the dial is between stations. Hiss reduction is the waveform button in the header.

`/api/air` proxies the stream so the analyser can see it (same origin). Live radio is chunked. Finite files (Phish, Dead, Prairie Home, podcast episodes) forward `Range` and answer `206` with `Content-Length` and `Content-Range`. That is what makes archived shows start on iOS. A short silent WAV is looped during unlock so iOS does not drop the audio session between the tap and the real file.

Scanners are the exception. `/api/scan` reads the Broadcastify page for an HLS url, and `hls.js` plays it on a second audio element while the station is ducked. As of the Cloudflare port, Broadcastify serves an empty `hlsUrl` to anonymous requests, so the link check now drops every scanner and the Scan list is empty.

Podcasts are RSS. The latest enclosure is what plays, not the feed XML.

## Link check

`src/lib/link-check.ts` probes each station the same way the proxy will play it: range request, browser user-agent, follow redirects. Feeds get a longer timeout. Scanners must yield an HLS url. Prairie Home tries recent Saturdays. Relisten picks a show and checks the first mp3.

`/api/links` takes up to 8 ids. The bottom strip runs two workers, then retries whatever failed. If nothing answers, the strip stays up with Retry and the dial is left as-is. Stations that answer become the live set. Quiet ones disappear from the lists and from seek.

## What was taken out

- The jam mode: trance bass sequencer, drum lanes, and the orbit button. The station used to mute and a synth took the speakers. It is gone from the face and from the engine.
- Full-screen visuals: liquid surface, fluid dock, scope overlay, color wash. `src/components/fluid-surface.tsx`, `liquid-surface.tsx`, `fluid-dock.tsx`, and `scope-overlay.tsx` are leftovers and are not mounted.
- The Boutique category, and the old Web and States categories. States folded into World.
- A blocking boot screen. The check still runs. It does not hold the cabinet.

## Files that are the radio

| Path | Role |
|---|---|
| `src/routes/index.tsx` | Cabinet page, prefs, power, tune, live set |
| `src/components/radio-face.tsx` | Dial, categories, show browser, scanner player, meter |
| `src/components/link-screen.tsx` | Bottom link strip |
| `src/lib/stations.ts` | Every station, category, and place |
| `src/lib/radio-engine.ts` | Audio graph, play, seek, duck, tape queue |
| `src/lib/tapes.ts` | Phish, Dead, Prairie Home pickers |
| `src/lib/link-check.ts` | Probes |
| `src/lib/heard.ts` | Heard-show memory |
| `src/lib/now-playing.ts` | Now-playing lookup |
| `src/routes/api/air.ts` | Stream proxy |
| `src/routes/api/links.ts` | Batch probe |
| `src/routes/api/shows.ts` | Year and show lists |
| `src/routes/api/pick.ts` | Choose a recording |
| `src/routes/api/scan.ts` | Scanner HLS lookup |
| `src/routes/api/now.ts` | Now playing |
| `src/styles.css` | Cabinet, dial, meter, dock |

`screenshots/` is the visual record of earlier passes (six categories, the show shelf, the heard row, scans). The auth, multiplayer, and app-data trees under `src/lib` are the app-builder scaffold. The radio does not use them.

## Things that will confuse a listener if forgotten

- Bears and Sox are one station. On a day with no game, both names are ESPN 1000 talk.
- Cubs on 104.3 and 670 The Score are one broadcast.
- Packers on 95.7 is music until Sunday.
- Prairie Home is easy to miss because Pods stays empty until Drama is tapped.
- A few podcast feeds time out on the first probe and recover on the retry. If the strip is dismissed after a flaky pass, those shows stay dark until the next open.
- Scanner feeds depend on Broadcastify still publishing a public HLS url.
