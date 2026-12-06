#!/usr/bin/env node
/** Renders public/favicon.svg into the PNG icons the PWA manifest needs. Needs Playwright's Chromium. */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const svg = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(file, size, { maskable = false } = {}) {
  await page.setViewportSize({ width: size, height: size });
  // Maskable icons keep the art inside the centre 80% and run the background to the edge.
  const art = maskable ? 0.74 : 1;
  const inset = ((1 - art) / 2) * 100;
  await page.setContent(
    `<style>html,body{margin:0;background:${maskable ? "#070814" : "transparent"}}
     svg{position:absolute;left:${inset}%;top:${inset}%;width:${art * 100}%;height:${art * 100}%}</style>${svg}`,
  );
  await page.screenshot({
    path: new URL(`../public/${file}`, import.meta.url).pathname,
    omitBackground: !maskable,
  });
  console.log("wrote", file);
}

for (const size of [48, 72, 96, 128, 144, 152, 167, 180, 192, 512, 1024]) {
  await render(`icon-${size}.png`, size);
}
await render("icon-maskable-192.png", 192, { maskable: true });
await render("icon-maskable-512.png", 512, { maskable: true });

async function splash(file, width, height) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>
    html,body{margin:0;height:100%;background:#070814;color:#e8fbff;
      font-family:ui-sans-serif,system-ui,sans-serif;display:grid;place-items:center}
    .mark{width:28vh;height:28vh}
    h1{margin:1.2rem 0 0;font-size:6vh;letter-spacing:.08em}
    p{margin:.4rem 0 0;letter-spacing:.22em;text-transform:uppercase;color:#3de7ff;font-size:2vh}
  </style>
  <div style="text-align:center">
    ${svg.replace("<svg ", '<svg class="mark" ')}
    <h1>Midwest Dial</h1>
    <p>Rock River · Quad Cities · Des Moines</p>
  </div>`);
  await page.screenshot({
    path: new URL(`../public/${file}`, import.meta.url).pathname,
  });
  console.log("wrote", file);
}

await splash("splash-1170x2532.png", 1170, 2532);
await splash("splash-1284x2778.png", 1284, 2778);
await browser.close();
