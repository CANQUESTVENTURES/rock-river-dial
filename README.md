# Midwest Dial

A phone-first retro radio for Rock River, the Quad Cities, Des Moines, Madison, Minneapolis–St. Paul, and Chicago. Web Archive holds the shared internet, jam, archive, and scripture listening.

How the radio works today is in `NOTES.md`. Deploy steps are in `DEPLOY_CLOUDFLARE.md`. Store listing copy is in `store-kit/listing.md`.

## Run it

```bash
npm install
npm run dev            # Vite + workerd on :8080
npm run build
npm run lint && npm run typecheck && npm test
```

## City maps

The title screen draws a real map of the selected area behind the dial. Changing the city cross-fades to the next map. Web Archive uses a regional Midwest map.

- City maps: OpenStreetMap, simplified into `public/maps/*.svg`. © OpenStreetMap contributors.
- Web Archive: Natural Earth (public domain), `public/maps/web-archive.svg`.
- Rebuild: `python3 scripts/build-city-maps.py` (needs network; Overpass + Natural Earth).

No tile server or API key is used at runtime.

## Ad slots

Every city keeps the same outlined slots. A sold ad is dropped in from one file: `src/lib/city-ads.ts`.

1. Add the creative to `src/lib/ad-info.ts` if it needs a new logo or card.
2. Put that object on the city's slot in `CITY_ADS`.
3. Leave a slot out, or set it to `null`, and the outline stays empty. Layout does not change.

Slot ids:

| Slot                                     | Where it shows                           |
| ---------------------------------------- | ---------------------------------------- |
| `homeLeft`, `homeRight`                  | Title screen, top pair                   |
| `homeFeatured`                           | Title screen, full-width spot            |
| `homeBanner`, `homeSponsor`, `homeLocal` | Title screen, bottom row                 |
| `header1`–`header4`                      | Player header tiles (Quad Cities layout) |
| `header`, `daypart`, `tab`               | Player header on the other cities        |
| `visual`                                 | Visualizer footer                        |
| `link`                                   | Linking strip                            |

Quad Cities is the demo area and still carries sample ads so the spots can be checked. Those samples are not sold sponsorships. Every other city ships with empty slots.

Classifieds samples also live only on the Quad Cities edition (`src/lib/classifieds.ts`).

`SPONSORS.enabled` in `src/lib/sponsors.ts` hides every slot when set to false.

## Preview Worker (do not deploy live from this branch)

The live Worker name stays `rock-river-dial`. To put this branch on a separate preview Worker:

```bash
npm run build
npx wrangler deploy --name midwest-test-rock-river-dial
```

That publishes `https://midwest-test-rock-river-dial.<account>.workers.dev` without replacing the live `rock-river-dial` Worker. Confirm the account subdomain in the Cloudflare dashboard (`cantrellcreativemedia` if that is the account in use).

## Store packaging

See `store-kit/listing.md` for remaining publisher items (developer accounts, support URL, native wrap). The web app already has icons, splash images, a manifest, and `/privacy`.
