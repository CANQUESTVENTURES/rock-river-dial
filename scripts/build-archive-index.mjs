#!/usr/bin/env node
/**
 * Rebuilds src/lib/archive-index.json: the episode list for the archive.org acts
 * (Art Bell, The Shadow, X Minus One, Dragnet, Lights Out, Bob and Ray, Jean Shepherd, Apollo),
 * the Live Music Archive etree bands Relisten does not carry (Low, Particle, EOTO, Big Gigantic),
 * and the LibriVox scripture texts (King James Bible, Quran, Bhagavad Gita, Tao Te Ching,
 * Dhammapada, Book of Mormon).
 *
 * The other jam and indie bands are served live from Relisten (also the Live Music Archive);
 * `npm run check:stations` samples them. Gov't Mule, Medeski Martin & Wood and Shpongle have no
 * items in the Live Music Archive, so they are not offered.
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

/** Live Music Archive band collections on archive.org (bands Relisten does not have). */
const ETREE = {
  low: { collection: "LowMusic" },
  particle: { collection: "Particle" },
  eoto: { collection: "EOTOband" },
  biggigantic: { collection: "BigGigantic" },
};

/**
 * Fan-uploaded electronic sets on archive.org (mediatype audio, not etree). Test build only, rights not
 * cleared: see UNCLEARED_ACTS in src/lib/acts.ts. Each item is one set; `minTotal` keeps out singles and remixes.
 */
const SETS = {
  prydz: {
    search: 'title:("Eric Prydz" OR "Pryda") AND mediatype:audio AND NOT collection:etree',
    include: /live|essential mix|radio|set\b|presents|opus|festival|mix\b/i,
    exclude: /remix|\bvs\.?\b|cd rip|call on me|pjanoo|bring me back|club mix|\(hq\)|the best/i,
    minTotal: 1800,
    strip: /^eric prydz\s*[-:]?\s*/i,
  },
  tipper: {
    items: [
      "DNALOUNGE-2004-06-26",
      "2004DNALoungeBreaksSet",
      "2001DNALoungeBreaksSet",
      "NuBreaks.com2000",
      "DaveTipperBbcRadio12004",
      "Tipper20040118AnnieNightingaleECTDaveTipperAnnieOnOne",
      "Tipper-CosmAmbientSet",
      "tipperresonancefestambientset",
      "tipper-2015-symbiosis-sunrise-set",
      "tipper-ssbd",
    ],
    minTotal: 1200,
    strip: /^(?:dave )?tipper\s*[-:@]?\s*/i,
  },
  ott: { items: ["OttLiveGnomelandia"], minTotal: 1200, strip: /^ott\s*[-:]?\s*/i },
  desertdwellers: {
    items: [
      "DesertDwellers01",
      "DD2017-11-03.Dallas_Akg481_Onstage_Matrix",
      "desert-dwellers-2017.11.11-live-fox-theatre-boulder-co-24bit-96k",
    ],
    minTotal: 1200,
    strip: /^desert dwellers\s*[-:]?\s*/i,
  },
};

/** LibriVox items, played section by section. Files prefer the 64 kbps MP3 (speech, fast start). */
const SCRIPTURE = {
  kjv: { item: "bible_kjv_complete_2001_librivox", label: "King James Bible", books: "kjv" },
  quran: { item: "meaning_glorious_koran_0810_librivox", label: "Quran" },
  gita: { item: "bhagavad_gita_0803_librivox", label: "Bhagavad Gita" },
  tao: { item: "tao_teh_king_librivox", label: "Tao Te Ching" },
  dhammapada: { item: "dhammapada_0707_librivox", label: "Dhammapada" },
  mormon: { item: "bookofmormon_1401_librivox", label: "Book of Mormon", books: "mormon" },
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

function sourceRank(id) {
  if (/sbd|soundboard/i.test(id)) return 0;
  if (/matrix|mtx/i.test(id)) return 1;
  if (/aud|akg|schoeps|dpa|mk4|mk41|cmc|sp-?cmc|nak|km1/i.test(id)) return 2;
  return 3;
}

async function etreeSearch(collection) {
  const url =
    "https://archive.org/advancedsearch.php?" +
    new URLSearchParams([
      ["q", `collection:${collection} AND mediatype:etree`],
      ["fl[]", "identifier"],
      ["fl[]", "title"],
      ["fl[]", "date"],
      ["fl[]", "venue"],
      ["fl[]", "coverage"],
      ["fl[]", "downloads"],
      ["rows", "5000"],
      ["output", "json"],
    ]);
  const body = await getJson(url);
  return body?.response?.docs ?? [];
}

async function buildEtree(act, cfg) {
  const docs = await etreeSearch(cfg.collection);
  const byDate = new Map();
  for (const d of docs) {
    const title = text(d.title);
    if (!/ live at /i.test(title) && !/live/i.test(title)) continue;
    const date =
      (/^\d{4}-\d{2}-\d{2}/.test(text(d.date)) ? text(d.date).slice(0, 10) : "") ||
      parseDate(title, d.identifier);
    if (date.length !== 10) continue;
    const list = byDate.get(date) ?? [];
    list.push({ ...d, date });
    byDate.set(date, list);
  }
  console.log(`${act}: ${docs.length} item(s), ${byDate.size} date(s)`);
  const dates = [...byDate.keys()].sort();
  const rows = await pool(dates, 10, async (date) => {
    const candidates = byDate
      .get(date)
      .sort(
        (a, b) =>
          sourceRank(a.identifier) - sourceRank(b.identifier) ||
          (b.downloads ?? 0) - (a.downloads ?? 0),
      )
      .slice(0, 3);
    for (const c of candidates) {
      const item = await metadata(c.identifier);
      const tracks = (item?.files ?? []).filter(
        (f) => /vbr mp3/i.test(f.format ?? "") && f.name.toLowerCase().endsWith(".mp3"),
      );
      if (tracks.length < 4) continue;
      const venue = text(c.venue) || (text(c.title).match(/live at (.+?) on \d{4}/i)?.[1] ?? "");
      const city = text(c.coverage);
      const label = [venue, city].filter(Boolean).join(", ") || text(c.title);
      return { item: c.identifier, file: "", date, title: label };
    }
    return null;
  });
  return rows.filter(Boolean);
}

async function buildSets(act, cfg) {
  let ids = [...(cfg.items ?? [])];
  if (cfg.search) {
    const found = await search(cfg.search);
    ids.push(
      ...found
        .filter((d) => cfg.include.test(text(d.title)) && !cfg.exclude.test(text(d.title)))
        .map((d) => d.identifier),
    );
  }
  ids = [...new Set(ids)];
  console.log(`${act}: ${ids.length} candidate item(s)`);
  const rows = await pool(ids, 6, async (id) => {
    const item = await metadata(id);
    if (!item?.metadata) return null;
    const tracks = (item.files ?? []).filter(
      (f) => /vbr mp3/i.test(f.format ?? "") && f.name.toLowerCase().endsWith(".mp3"),
    );
    const total = tracks.reduce((t, f) => t + seconds(f.length), 0);
    if (tracks.length === 0 || total < cfg.minTotal) return null;
    const raw = text(item.metadata.title);
    const metaDate = text(item.metadata.date).slice(0, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(metaDate) ? metaDate : parseDate(raw, id);
    let title = clean(raw, cfg.strip);
    if (!title) title = raw;
    return { item: id, file: "", date, title };
  });
  return rows.filter(Boolean);
}

const KJV_BOOK_FIXES = { Phillipians: "Philippians" };

function sectionTitle(raw) {
  return text(raw)
    .replace(/^\d+\s*-\s*/, "")
    .replace("Intoductory", "Introductory")
    .trim();
}

/** Splits "Genesis Ch. 1 - 14" into a book and its section label. */
function splitBook(kind, title) {
  if (kind === "kjv") {
    let m = title.match(/^(.+?)\s+(?:Chs?\.\s*|Ch\s+)(\d.*)$/);
    if (!m) m = title.match(/^(.+?)\s+(\d[\d\s-]*)$/);
    if (m) {
      const book = KJV_BOOK_FIXES[m[1]] ?? m[1];
      return [book, /psalms/i.test(book) ? `Psalms ${m[2]}` : `Ch. ${m[2]}`];
    }
    return [title, title];
  }
  if (kind === "mormon") {
    const m = title.match(/^(.+?)\s+(\d[\d\s,-]*)$/);
    if (m) return [m[1], `${m[1]} ${m[2]}`];
    return [title, title];
  }
  return [null, title];
}

async function buildScripture(id, cfg) {
  const item = await metadata(cfg.item);
  if (!item) return null;
  const mp3 = (item.files ?? []).filter((f) => f.name.toLowerCase().endsWith(".mp3"));
  const small = mp3.filter((f) => /_64kb\.mp3$/i.test(f.name));
  const pickFrom = small.length ? small : mp3.filter((f) => !/_(64|128)kb\.mp3$/i.test(f.name));
  pickFrom.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const books = [];
  for (const f of pickFrom) {
    const title = sectionTitle(f.title) || f.name;
    const [book, section] = splitBook(cfg.books, title);
    const name = book ?? cfg.label;
    let entry = books.at(-1);
    if (!entry || entry.title !== name) {
      entry = { title: name, files: [], titles: [] };
      books.push(entry);
    }
    entry.files.push(f.name);
    entry.titles.push(section);
  }
  console.log(`${id}: ${pickFrom.length} section(s) in ${books.length} book(s)`);
  return { item: cfg.item, label: cfg.label, books };
}

let previous = { acts: {} };
try {
  previous = JSON.parse(readFileSync(OUT, "utf8"));
} catch {
  /* first run */
}

const result = {
  generated: new Date().toISOString(),
  acts: { ...previous.acts },
  scripture: { ...(previous.scripture ?? {}) },
};

for (const [act, cfg] of Object.entries({ ...ACTS, ...ETREE, ...SETS })) {
  if (only && !only.has(act)) continue;
  const whole = Boolean(cfg.collection || cfg.minTotal);
  let entries = cfg.collection
    ? await buildEtree(act, cfg)
    : cfg.minTotal
      ? await buildSets(act, cfg)
      : await buildAct(act, cfg);
  const before = entries.length;
  if (verify && !whole) {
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

for (const [id, cfg] of Object.entries(SCRIPTURE)) {
  if (only && !only.has(id)) continue;
  const built = await buildScripture(id, cfg);
  if (built) result.scripture[id] = built;
}

const lines = Object.entries(result.acts).map(
  ([act, v]) =>
    `    ${JSON.stringify(act)}: {\n      "items": ${JSON.stringify(v.items)},\n      "e": [\n${v.e.map((e) => "        " + JSON.stringify(e)).join(",\n")}\n      ]\n    }`,
);
const scriptureLines = Object.entries(result.scripture).map(
  ([id, v]) =>
    `    ${JSON.stringify(id)}: {\n      "item": ${JSON.stringify(v.item)},\n      "label": ${JSON.stringify(v.label)},\n      "books": [\n${v.books.map((b) => "        " + JSON.stringify(b)).join(",\n")}\n      ]\n    }`,
);
writeFileSync(
  OUT,
  `{\n  "generated": ${JSON.stringify(result.generated)},\n  "acts": {\n${lines.join(",\n")}\n  },\n  "scripture": {\n${scriptureLines.join(",\n")}\n  }\n}\n`,
);
console.log("wrote", OUT);
