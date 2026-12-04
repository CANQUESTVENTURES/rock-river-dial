#!/usr/bin/env node
/**
 * Health-check every selectable station, feed, and archive.
 *
 *   npm run check:stations                 deep check (reads real audio bytes), exit 1 if any are dead
 *   npm run check:stations -- --quick      header-only, same probe the app runs
 *   npm run check:stations -- --write      also refresh src/lib/station-health.json
 *   npm run check:stations -- --ids wern,wort --retries 1
 *
 * The app seeds its dial from station-health.json (dead stations never show),
 * then re-checks live in the background. Rerun with --write before a deploy.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STATIONS } from "../src/lib/stations.ts";
import { checkStation } from "../src/lib/link-check.ts";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};

const mode = flag("quick") ? "quick" : "deep";
const retries = Number(value("retries", "2"));
const concurrency = Number(value("concurrency", "6"));
const only = value("ids", "") ? new Set(value("ids", "").split(",")) : null;
const list = STATIONS.filter((station) => !only || only.has(station.id));

async function check(station) {
  let last = { ok: false, reason: "not run" };
  for (let attempt = 0; attempt <= retries; attempt++) {
    last = await checkStation(station, mode);
    if (last.ok) return last;
    await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
  }
  return last;
}

const results = [];
let cursor = 0;
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (cursor < list.length) {
      const station = list[cursor++];
      const result = await check(station);
      results.push({ station, ...result });
      console.log(
        `${result.ok ? "ok  " : "DEAD"}  ${station.id.padEnd(18)} ${result.ok ? (result.detail ?? "") : result.reason}`,
      );
    }
  }),
);

const dead = results.filter((r) => !r.ok).sort((a, b) => a.station.id.localeCompare(b.station.id));
console.log(`\n${results.length - dead.length}/${results.length} answering (${mode} check)`);
for (const r of dead) console.log(`  dead: ${r.station.id} (${r.station.name}) - ${r.reason}`);

if (flag("write")) {
  if (only) {
    console.error("--write needs a full run; drop --ids");
    process.exit(2);
  }
  const file = fileURLToPath(new URL("../src/lib/station-health.json", import.meta.url));
  const snapshot = {
    checkedAt: new Date().toISOString(),
    mode,
    dead: dead.map((r) => ({ id: r.station.id, reason: r.reason })),
  };
  writeFileSync(file, JSON.stringify(snapshot, null, 2) + "\n");
  console.log(`wrote ${file}`);
}

process.exit(dead.length > 0 && !flag("write") ? 1 : 0);
