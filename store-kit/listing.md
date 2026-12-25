# Midwest Dial store kit

Placeholder listing copy. No screenshots of real sponsors. The mark is `public/favicon.svg`; PNG sizes are written by `node scripts/make-icons.mjs` into `public/`.

`npm run build:store` is the build that leaves uncleared archive acts out. The ordinary test build keeps them.

## Short description

A retro AM/FM dial for six Midwest cities.

## Long description

Midwest Dial is a phone radio with a real dial. Pick Rock River (Rockford), the Quad Cities, Des Moines, Madison, Minneapolis–St. Paul, or Chicago. Local news, music, sports, public radio, and college stations stay with that city. Jam shows, archive audio, scripture readings, and internet stations are shared.

Your city is remembered on the device. You can add your own stations. Nothing here needs an account. Playback can keep going with the screen locked, where the phone allows it, and the lock screen shows the station.

## Keywords

radio, AM, FM, Midwest, Rockford, Quad Cities, Des Moines, Madison, Minneapolis, Chicago, public radio, sports radio

## Screenshots in this folder

| File                                 | Size      | Use                         |
| ------------------------------------ | --------- | --------------------------- |
| `screenshots/apple-1290x2796.png`    | 1290×2796 | Apple iPhone 6.9"           |
| `screenshots/apple-1284x2778.png`    | 1284×2778 | Apple iPhone 6.5"           |
| `screenshots/ipad-2064x2752.png`     | 2064×2752 | Apple iPad 13"              |
| `screenshots/play-1080x1920.png`     | 1080×1920 | Google Play phone           |
| `screenshots/feature-1024x500.png`   | 1024×500  | Google Play feature graphic |
| `screenshots/microsoft-1366x768.png` | 1366×768  | Microsoft Store             |
| `screenshots/amazon-1280x720.png`    | 1280×720  | Amazon Appstore             |
| `screenshots/wide-1280x800.png`      | 1280×800  | Wide manifest shot          |
| `icon-300.png`                       | 300×300   | Microsoft Store icon        |

The 512×512 icon for Amazon is `public/icon-512.png`. The PWA manifest uses `public/screenshots/phone.png` (1170×2532, the title screen) and `public/screenshots/wide.png` (1280×800).

## Still required before a store submission

These are not in the repo. The publisher supplies them:

- Apple, Google, Microsoft, and Amazon developer accounts
- A public support URL and a working contact inbox. The About form currently logs the note; it does not send mail. `advertise@midwestdial.com` is listed, but delivery is not wired.
- A public privacy policy URL. The in-app page is `/privacy`; stores need that page on the production host.
- Privacy nutrition labels (Apple) and the Data safety form (Google): data stays on device (city, volume, frequency, hiss, heard shows, stations the listener adds). Location is used only to pick a city and is not stored. No account, no analytics SDK, no ad network. The app's server fetches the stream the listener plays.
- Age rating / content rating questionnaire
- Export compliance (standard encryption only, HTTPS)
- A signed build (Apple) or an Android App Bundle (Google). This repo is the web app and the PWA. It is not wrapped in a native shell yet.
- Store screenshots should be recaptured after the map and ad-slot changes.
- The ordinary test build still includes uncleared archive acts. Use `npm run build:store` for a store candidate.
- `INTRO_SRC` (`/audio/intro-sting.mp3`) is unused and the file is not in the repo.
