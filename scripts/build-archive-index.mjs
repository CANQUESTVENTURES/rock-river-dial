#!/usr/bin/env node
/**
 * Rebuilds src/lib/archive-index.json: the episode list for the archive.org acts
 * (Art Bell, The Shadow, X Minus One, Dragnet, Lights Out, Bob and Ray, Jean Shepherd, Apollo).
 *
 *   node scripts/build-archive-index.mjs            build and HEAD-verify every file (a few minutes)
 *   node scripts/build-archive-index.mjs --no-verify
 *   node scripts/build-archive-index.mjs --only dragnet,apollo
 *
 * Sources are named archive.org items (and, for Art Bell and Shepherd, a title search over
 * single-episode items). Everything is a fan or archivist upload; see NOTES.md on rights.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/lib/archive-index.json", import.meta.url));
const UA = "Mozilla/5.0 (compatible; RockRiverDial/1.0)";
const args = process.argv.slice(2);
const verify = !args.includes("--no-verify");
const only = args.includes("--only") ? new Set(args[args.indexOf("--only") + 1].split(",")) : null;

const APOLLO = [
  ["Apollo7Highlights", "Apollo 7", "1968-10-11"],
  ["Apollo8Highlights", "Apollo 8", "1968-12-21"],
  ["Apollo9Highlights", "Apollo 9", "1969-03-03"],
  ["Apollo10Highlights", "Apollo 10", "1969-05-18"],
  ["Apollo11AudioHighlights", "Apollo 11", "1969-07-16"],
  ["Apollo12Highlights", "Apollo 12", "1969-11-14"],
  ["Apollo13Highlights", "Apollo 13", "1970-04-11"],
  ["Apollo14Highlights", "Apollo 14", "1971-01-31"],
  ["Apollo15Highlights", "Apollo 15", "1971-07-26"],
  ["Apollo16Highlights", "Apollo 16", "1972-04-16"],
  ["Apollo17Highlights", "Apollo 17", "1972-12-07"],
];

const ACTS = {
  shadow: {
    items: ["the-shadow-1938-10-09-141-death-stalks-the-shadow"],
    strip: /^the shadow\s*/i,
  },
  xminus: { items: ["OTRR_X_Minus_One_Singles"], strip: /^x minus one\s*/i },
  dragnet: { items: ["OTRR_Dragnet_Singles"], strip: /^dragnet\s*/i },
  lightsout: { items: ["LightsOutoldTimeRadio"], strip: /^lights out\s*/i },
  bobray: {
    items: [
      "bob-and-ray-1948-08-26-roving-reporter-ray-goulding",
      "BobRay--bobRayPresentTheCbsRadioNetwork1959-60",
    ],
    strip: /^bob (?:&|and) ray\s*/i,
    minSeconds: 240,
  },
  shepherd: {
    search: 'title:("The Jean Shepherd Show") AND collection:oldtimeradio AND mediatype:audio',
    strip: /^the jean shepherd show\s*(?:\(wor(?: am)?\))?\s*/i,
    perItem: 1,
  },
  artbell: {
    searches: [
      'title:("coast to coast am with art bell") AND mediatype:audio',
      'title:("dreamland with art bell") AND mediatype:audio',
      'title:("art bell") AND mediatype:audio AND date:[1988-01-01 TO 2019-01-01]',
    ],
    strip: /^(?:coast to coast am|dreamland)(?: with art bell)?\s*/i,
    perItem: 1,
    maxBytes: 330e6,
  },
  apollo: { fixed: true },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(60000),
      });
      if (res.ok) return await res.json();
    } catch {
      /* retry */
    }
    await sleep(800 * (i + 1));
  }
  return null;
}

async function search(q) {
  const out = [];
  for (let page = 1; page <= 4; page++) {
    const url =
      "https://archive.org/advancedsearch.php?" +
      new URLSearchParams([
        ["q", q],
        ["fl[]", "identifier"],
        ["fl[]", "title"],
        ["rows", "1000"],
        ["page", String(page)],
        ["output", "json"],
      ]);
    const body = await getJson(url);
    const docs = body?.response?.docs ?? [];
    out.push(...docs);
    if (docs.length < 1000) break;
  }
  return out;
}

const text = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? ""));

function seconds(value) {
  if (value == null) return 0;
  const s = String(value);
  if (s.includes(":")) return s.split(":").reduce((t, p) => t * 60 + Number(p), 0);
  return Number(s) || 0;
}

/** YYYY-MM-DD, YYYY-MM, YYYY, or "" from whatever the file or title says. */
function parseDate(...sources) {
  for (const src of sources) {
    let m = src.match(/\b((?:19|20)\d\d)[-._ ](\d\d)[-._ ](\d\d)\b/);
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31)
      return `${m[1]}-${m[2]}-${m[3]}`;
    m = src.match(/\b((?:19|20)\d\d)[-._ ](\d\d)[-._ ]xx\b/i);
    if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2]}`;
    m = src.match(/\b((?:19|20)\d\d)[-._ ]xx[-._ ]xx\b/i);
    if (m) return m[1];
    m = src.match(/\b((?:19|20)\d\d)\s*[/ ]\s*(\d\d)\/(\d\d)\b/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2]}-${m[3]}`;
    m = src.match(/(?:^|[^\d])(\d\d)-(\d\d)-(\d\d)(?:[^\d]|$)/);
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 && +m[1] >= 30 && +m[1] <= 99) {
      return `19${m[1]}-${m[2]}-${m[3]}`;
    }
  }
  return "";
}

function clean(raw, strip) {
  let t = raw.replace(/\.mp3$/i, "").replace(/_/g, " ");
  const dream = /dreamland/i.test(t.slice(0, 40)) && strip && /dreamland/.test(strip.source);
  t = t.replace(/\b(?:19|20)[\dx]{1,2}[-._ ](?:\d\d?|xx)[-._ ](?:\d\d?|xx)\b/gi, " ");
  t = t.replace(/\[\s*\]/g, " ");
  t = t.replace(/\b\d\d-\d\d-\d\d\b/g, " ");
  t = t.replace(/\b(?:19|20)\d\d\s*[/ ]\s*\d\d\/\d\d\b/g, " ");
  t = t.replace(/\(date approximate\)/gi, " ");
  t = t
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:[-–:]\s*)+/, "");
  if (strip) t = t.replace(strip, "").trim();
  t = t
    .replace(/^(?:[-–:]\s*)+/, "")
    .replace(/(?:\s*[-–:])+$/, "")
    .trim();
  t = t.replace(/\s+-\s+(?:NA|N\/A)$/i, "").trim();
  return dream && t ? `Dreamland: ${t}` : t;
}

function entriesFor(act, item, cfg) {
  const files = (item.files ?? []).filter((f) => f.name.toLowerCase().endsWith(".mp3"));
  const picked = [];
  for (const f of files) {
    const len = seconds(f.length);
    if (len < (cfg.minSeconds ?? 180)) continue;
    const size = Number(f.size ?? 0);
    if (cfg.maxBytes && size > cfg.maxBytes) continue;
    if (/sample|trailer|preview|intro only/i.test(f.name)) continue;
    picked.push(f);
  }
  const chosen = cfg.perItem ? picked.slice(0, cfg.perItem) : picked;
  const itemTitle = text(item.metadata?.title);
  return chosen.map((f) => {
    const base = f.name.replace(/\.mp3$/i, "");
    const fileTitle = text(f.title) && !/^(tmp|none)$/i.test(text(f.title)) ? text(f.title) : base;
    const date = parseDate(
      base,
      fileTitle,
      cfg.perItem ? itemTitle : "",
      cfg.perItem ? item.metadata?.identifier : "",
    );
    const title = clean(cfg.perItem && fileTitle === base ? itemTitle : fileTitle, cfg.strip);
    return { item: item.metadata.identifier, file: f.name, date, title: title || base };
  });
}

async function metadata(id) {
  return getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`);
}

async function pool(list, size, fn) {
  const out = new Array(list.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (cursor < list.length) {
        const i = cursor++;
        out[i] = await fn(list[i], i);
      }
    }),
  );
  return out;
}

function artBellOk(entry, itemTitle) {
  const t = `${itemTitle} ${entry.title}`;
  if (/compilation|collection|best of|marathon of|complete|\bpodcast\b/i.test(itemTitle))
    return false;
  if (!/art bell|coast to coast|dreamland/i.test(t) && !/art.?bell/i.test(entry.item)) return false;
  const year = Number(entry.date.slice(0, 4));
  return year >= 1990 && year <= 2018 && entry.date.length >= 7;
}

async function buildAct(act, cfg) {
  const entries = [];
  if (cfg.fixed) {
    for (const [id, name, date] of APOLLO) {
      const item = await metadata(id);
      if (!item) continue;
      const mp3 = (item.files ?? []).find(
        (f) => f.name.toLowerCase().endsWith(".mp3") && seconds(f.length) > 600,
      );
      if (mp3) entries.push({ item: id, file: mp3.name, date, title: `${name} Highlights` });
    }
    return entries;
  }
  let ids = [...(cfg.items ?? [])];
  const isSearch = Boolean(cfg.search || cfg.searches);
  if (isSearch) {
    const found = [];
    for (const q of cfg.searches ?? [cfg.search]) found.push(...(await search(q)));
    ids = [...new Set(found.map((d) => d.identifier))];
  }
  console.log(`${act}: ${ids.length} item(s) to read`);
  const items = await pool(ids, isSearch ? 10 : 2, async (id) => metadata(id));
  for (const item of items) {
    if (!item?.metadata) continue;
    const found = entriesFor(act, item, cfg);
    for (const e of found) {
      if (act === "artbell" && !artBellOk(e, text(item.metadata.title))) continue;
      if (act === "shepherd" && !/shepherd/i.test(`${text(item.metadata.title)} ${e.title}`))
        continue;
      entries.push(e);
    }
  }
  // Same episode uploaded twice: keep the first.
  const seen = new Set();
  return entries.filter((e) => {
    const key = `${e.date}|${e.title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 28)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function alive(entry) {
  const url = `https://archive.org/download/${entry.item}/${encodeURIComponent(entry.file)}`;
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Range: "bytes=0-1" },
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });
      await res.body?.cancel().catch(() => {});
      const type = (res.headers.get("content-type") ?? "").toLowerCase();
      if (
        (res.status === 200 || res.status === 206) &&
        (type.startsWith("audio/") || type.includes("octet"))
      )
        return true;
      if (res.status === 404 || res.status === 403) return false;
    } catch {
      /* retry */
    }
    await sleep(500);
  }
  return false;
}

let previous = { acts: {} };
try {
  previous = JSON.parse(readFileSync(OUT, "utf8"));
} catch {
  /* first run */
}

const result = { generated: new Date().toISOString(), acts: { ...previous.acts } };

for (const [act, cfg] of Object.entries(ACTS)) {
  if (only && !only.has(act)) continue;
  let entries = await buildAct(act, cfg);
  const before = entries.length;
  if (verify) {
    const ok = await pool(entries, 12, alive);
    entries = entries.filter((_, i) => ok[i]);
  }
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const items = [...new Set(entries.map((e) => e.item))];
  result.acts[act] = {
    items,
    e: entries.map((e) => {
      const base = e.file.replace(/\.mp3$/i, "");
      return [items.indexOf(e.item), e.file, e.date, e.title === base ? "" : e.title];
    }),
  };
  console.log(`${act}: ${entries.length}/${before} kept`);
}

const lines = Object.entries(result.acts).map(
  ([act, v]) =>
    `    ${JSON.stringify(act)}: {\n      "items": ${JSON.stringify(v.items)},\n      "e": [\n${v.e.map((e) => "        " + JSON.stringify(e)).join(",\n")}\n      ]\n    }`,
);
writeFileSync(
  OUT,
  `{\n  "generated": ${JSON.stringify(result.generated)},\n  "acts": {\n${lines.join(",\n")}\n  }\n}\n`,
);
console.log("wrote", OUT);
