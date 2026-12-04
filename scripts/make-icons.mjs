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

await render("icon-180.png", 180);
await render("icon-192.png", 192);
await render("icon-512.png", 512);
await render("icon-maskable-512.png", 512, { maskable: true });
await browser.close();
