import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CATEGORIES, STATIONS, bandLimits, matchStation } from "../src/lib/stations.ts";
import { looksLikeAudio } from "../src/lib/link-check.ts";
import { trackUrl } from "../src/lib/tapes.ts";

const health = JSON.parse(
  readFileSync(new URL("../src/lib/station-health.json", import.meta.url), "utf8"),
);

test("station ids are unique and well formed", () => {
  const ids = STATIONS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9-]{1,40}$/);
});

test("every station has a source and a known category", () => {
  const known = new Set(CATEGORIES.map((c) => c.id));
  for (const s of STATIONS) {
    assert.ok(s.stream || s.feed || s.tape, `${s.id} has no source`);
    if (s.stream) assert.match(s.stream, /^https?:\/\//, `${s.id} stream must be a URL`);
    for (const c of s.categories) assert.ok(known.has(c), `${s.id}: unknown category ${c}`);
  }
});

test("dial stations sit inside their band and lock where they say", async () => {
  const { CITIES } = await import("../src/lib/cities.ts");
  for (const city of CITIES) {
    for (const s of STATIONS.filter((x) => !x.web && x.market === city.id)) {
      const { min, max } = bandLimits(s.band);
      assert.ok(s.freq >= min && s.freq <= max, `${s.id} is off the ${s.band} dial`);
      assert.equal(
        matchStation(s.band, s.freq, city.id)?.id,
        s.id,
        `${s.id} does not lock at its own frequency in ${city.id}`,
      );
    }
  }
});

test("the health snapshot only names real stations", () => {
  const ids = new Set(STATIONS.map((s) => s.id));
  for (const dead of health.dead) assert.ok(ids.has(dead.id), `${dead.id} is not a station`);
});

test("audio sniffing accepts MP3, ADTS and Ogg and rejects HTML", () => {
  assert.ok(looksLikeAudio(Uint8Array.from([0x49, 0x44, 0x33, 4])));
  assert.ok(looksLikeAudio(Uint8Array.from([0xff, 0xfb, 0x90, 0])));
  assert.ok(looksLikeAudio(Uint8Array.from([0xff, 0xf1, 0x50, 0x80])));
  assert.ok(looksLikeAudio(Uint8Array.from([0x4f, 0x67, 0x67, 0x53])));
  assert.ok(!looksLikeAudio(new TextEncoder().encode("<!DOCTYPE html>")));
});

test("tape tokens only ever resolve to allowlisted hosts", () => {
  const token = (urls) => Buffer.from(JSON.stringify(urls)).toString("base64url");
  assert.equal(
    trackUrl(token(["https://archive.org/download/x/y.mp3"]), 0),
    "https://archive.org/download/x/y.mp3",
  );
  assert.equal(trackUrl(token(["https://evil.example/a.mp3"]), 0), null);
  assert.equal(trackUrl(token(["https://archive.org/download/x/y.mp3"]), 3), null);
  assert.equal(trackUrl("not a token!", 0), null);
});

test("live-show acts are Jam and the other archives are Archive", () => {
  const jam = STATIONS.filter((s) => s.tape && s.categories.includes("jam"));
  assert.ok(jam.length >= 30, "the Jam tab should hold the bands");
  for (const s of jam) {
    assert.deepEqual(s.categories, ["jam"], `${s.id} must be Jam only`);
    assert.ok(
      ["jam", "indie", "morejam", "electronic"].includes(s.place),
      `${s.id} needs a Jam sub-chip`,
    );
  }
  const chips = (place) => jam.filter((s) => s.place === place).map((s) => s.id);
  assert.deepEqual(chips("jam"), ["phish", "dead", "kglw", "ween", "papadosio"]);
  assert.ok(
    chips("indie").includes("mmj") && chips("indie").includes("low") && chips("indie").length === 8,
  );
  assert.ok(chips("morejam").includes("sci") && chips("morejam").includes("biscuits"));
  assert.deepEqual(chips("electronic").sort(), ["desertdwellers", "ott", "prydz", "tipper"]);

  const archive = STATIONS.filter((s) => s.categories.includes("archive"));
  assert.ok(archive.length >= 9);
  for (const s of archive) {
    assert.deepEqual(s.categories, ["archive"], `${s.id} must be Archive only`);
    assert.ok(
      ["talk", "otr", "comedy", "space"].includes(s.place),
      `${s.id} needs an Archive sub-chip`,
    );
  }

  const scripture = STATIONS.filter((s) => s.categories.includes("scripture"));
  assert.deepEqual(
    scripture.filter((s) => s.place === "texts").map((s) => s.id),
    ["kjv", "quran", "gita", "tao", "dhammapada", "mormon"],
  );
  for (const s of scripture) {
    assert.deepEqual(s.categories, ["scripture"], `${s.id} must be Scripture only`);
    assert.ok(s.place === "texts" || s.place === "stations", `${s.id} needs a Scripture chip`);
  }
  const radios = scripture.filter((s) => s.place === "stations" && !s.tape).map((s) => s.id);
  for (const id of ["wqfl", "wilv", "wluv", "wmbi", "cbn-gospel", "cbn-ccm", "bott"]) {
    assert.ok(radios.includes(id), `${id} should be a Scripture station`);
  }
  assert.ok(
    STATIONS.filter((s) => !s.tape).every(
      (s) => !s.categories.some((c) => c === "archive" || c === "jam"),
    ),
  );
  assert.deepEqual(
    CATEGORIES.map((c) => c.id),
    ["news", "music", "sports", "world", "pods", "jam", "archive", "scripture"],
  );
});

test("the archive.org index is well formed", async () => {
  const { default: index } = await import("../src/lib/archive-index.json", {
    with: { type: "json" },
  });
  const { INDEX_ACTS, SCRIPTURE_ACTS } = await import("../src/lib/acts.ts");
  const { yearsFor, showsFor, scriptureBooks, scriptureSections, trackUrl } =
    await import("../src/lib/tapes.ts");
  const safe = /^[A-Za-z0-9._-]+$/;
  for (const act of INDEX_ACTS) {
    const data = index.acts[act];
    assert.ok(data && data.e.length >= 1, `${act} has no episodes`);
    for (const id of data.items) assert.match(id, safe, `${act}: odd item id ${id}`);
    for (const [at, file, date, title] of data.e) {
      assert.ok(data.items[at], `${act}: bad item index`);
      assert.ok(file === "" || /\.mp3$/i.test(file), `${act}: ${file} is not an mp3`);
      assert.match(date, /^(\d{4}(-\d{2}(-\d{2})?)?)?$/);
      assert.equal(typeof title, "string");
    }
    const years = await yearsFor(act);
    assert.ok(years.length > 0, `${act} has no years`);
    const shows = await showsFor(act, years[0]);
    assert.ok(shows.length > 0 && shows.every((x) => x.ref && x.label), `${act}: empty year`);
  }
  for (const act of SCRIPTURE_ACTS) {
    const sections = scriptureSections(act);
    assert.ok(sections.length >= 5, `${act} has too few sections`);
    for (const sec of sections)
      assert.match(sec.url, /^https:\/\/archive\.org\/download\/[^/]+\/[^/]+\.mp3$/i);
    assert.equal(
      new Set(sections.map((x) => x.ref)).size,
      sections.length,
      `${act}: duplicate refs`,
    );
    assert.equal(trackUrl(`s.${act}.1`, 0), sections[1].url);
    assert.equal(trackUrl(`s.${act}.1`, sections.length), null);
    assert.ok(scriptureBooks(act).length >= 1);
  }
  assert.equal(scriptureBooks("kjv").length, 66);
  assert.equal(scriptureBooks("kjv")[0].title, "Genesis");
  assert.equal(scriptureBooks("kjv")[0].testament, "Old Testament");
  assert.equal(scriptureBooks("kjv")[65].title, "Revelation");
  assert.equal(scriptureBooks("kjv")[65].testament, "New Testament");
  assert.equal(trackUrl("s.nope.0", 0), null);
});

test("uncleared fan uploads sit behind one flag", async () => {
  const { UNCLEARED_ACTS, ACTS } = await import("../src/lib/acts.ts");
  assert.deepEqual([...UNCLEARED_ACTS].sort(), [
    "artbell",
    "bobray",
    "desertdwellers",
    "ott",
    "prydz",
    "shepherd",
    "tipper",
  ]);
  for (const act of UNCLEARED_ACTS) assert.ok(ACTS.includes(act), `${act} is on in the test build`);
});

test("search matches name, call letters, frequency, city and heard shows", async () => {
  const { searchAll } = await import("../src/lib/search.ts");
  const names = (q, heard = []) =>
    searchAll(q, STATIONS, heard).map((h) =>
      h.kind === "station" ? h.station.id : `show:${h.show.date}`,
    );
  assert.equal(names("wsum")[0], "wsum");
  assert.ok(names("103.1").includes("wgfb"));
  assert.ok(names("rockford").includes("wgfb"));
  assert.equal(names("b103")[0], "wgfb");
  assert.ok(names("1000 am").includes("wmvp"));
  assert.ok(names("phish").includes("phish"));
  assert.ok(names("gizzard").includes("kglw"));
  assert.ok(names("jam bands").includes("phish"));
  assert.ok(names("art bell").includes("artbell"));
  assert.ok(names("apollo").includes("apollo"));
  assert.deepEqual(names("zzzzqq"), []);
  assert.deepEqual(names("   "), []);
  const heard = [
    {
      act: "phish",
      date: "1997-08-08",
      title: "1997-08-08 · World Music Theatre",
      artist: "Phish",
    },
  ];
  assert.ok(names("world music", heard).includes("show:1997-08-08"));
});

test("every station and act is tagged with real genres, and only the Rock River area is local", async () => {
  const { GENRES, POPULAR } = await import("../src/lib/genres.ts");
  const known = new Set(GENRES.map((g) => g.id));
  for (const s of STATIONS) {
    assert.ok(s.genres.length > 0, `${s.id} has no genres`);
    for (const g of s.genres) assert.ok(known.has(g), `${s.id}: unknown genre ${g}`);
  }
  for (const id of POPULAR) assert.ok(known.has(id), `popular genre ${id} is not defined`);
  const local = STATIONS.filter((s) => s.local).map((s) => s.id);
  for (const id of [
    "wgfb",
    "wrtb",
    "wzok",
    "wkgl",
    "wxxq",
    "wrok",
    "wxrx",
    "wnta",
    "wjvl",
    "wclo",
    "wbel",
    "wqfl",
    "wilv",
    "wluv",
  ]) {
    assert.ok(local.includes(id), `${id} should be local`);
  }
  // Only radio stations are local, never the archive acts or far-off streams.
  for (const s of STATIONS.filter((x) => x.local)) assert.ok(!s.tape, `${s.id} is an act`);
  assert.ok(!local.includes("wjjo") && !local.includes("wgn") && !local.includes("wnyc"));
});

test("genre results list local first, then other stations, then Jam and Archive acts", async () => {
  const { genreResults, suggestGenres } = await import("../src/lib/genres.ts");
  const ids = (groups, key) => groups.find((g) => g.key === key)?.stations.map((s) => s.id) ?? [];

  const country = genreResults("country", STATIONS, "rock-river");
  assert.deepEqual(
    country.map((g) => g.key),
    ["local"],
  );
  for (const id of ["wrtb", "wxxq", "wjvl", "wfps"])
    assert.ok(ids(country, "local").includes(id), `${id} is local country`);

  const pop = genreResults("pop", STATIONS, "rock-river");
  assert.deepEqual(pop.map((g) => g.key).slice(0, 2), ["local", "more"]);
  assert.ok(ids(pop, "local").includes("wgfb") && ids(pop, "local").includes("wzok"));
  assert.ok(ids(pop, "local").every((id) => STATIONS.find((s) => s.id === id).local));
  assert.ok(ids(genreResults("pop", STATIONS, "madison"), "local").includes("wmgn"));
  // Dial stations that reach the stateline come before internet streams.
  const more = pop.find((g) => g.key === "more").stations;
  const firstWeb = more.findIndex((s) => s.web);
  assert.ok(
    more.slice(0, firstWeb).every((s) => !s.web) && more.slice(firstWeb).every((s) => s.web),
  );

  const rock = genreResults("rock", STATIONS, "rock-river");
  assert.deepEqual(
    rock.map((g) => g.key),
    ["local", "more", "acts"],
  );
  assert.ok(ids(rock, "local").includes("wxrx") && ids(rock, "local").includes("wkgl"));
  assert.ok(ids(genreResults("rock", STATIONS, "madison"), "local").includes("wjjo"));
  assert.ok(ids(rock, "acts").includes("phish"));

  const otr = genreResults("old-time radio", STATIONS, "rock-river");
  assert.equal(otr.at(-1).key, "acts");
  assert.ok(ids(otr, "acts").includes("shadow") && ids(otr, "more").includes("cbs-mystery"));
  assert.deepEqual(
    genreResults("jam", STATIONS, "rock-river").map((g) => g.key),
    ["acts"],
  );

  const faith = genreResults("religious", STATIONS, "rock-river");
  assert.ok(ids(faith, "local").includes("wqfl") && ids(faith, "local").includes("wilv"));
  assert.ok(ids(genreResults("religious", STATIONS, "chicago"), "local").includes("wmbi"));
  assert.ok(ids(faith, "acts").includes("kjv"));
  assert.ok(ids(genreResults("gospel", STATIONS, "rock-river"), "more").includes("cbn-gospel"));
  assert.ok(!ids(faith, "local").includes("wnij"), "WNIJ is public radio, not religious");

  assert.deepEqual(suggestGenres("", STATIONS).slice(0, 3), ["rock", "classic rock", "country"]);
  assert.ok(
    suggestGenres("cla", STATIONS).includes("classical") &&
      suggestGenres("cla", STATIONS).includes("classic rock"),
  );
  assert.equal(suggestGenres("hip", STATIONS)[0], "hip-hop");
  assert.equal(suggestGenres("rap", STATIONS)[0], "hip-hop");
  assert.deepEqual(suggestGenres("zzzz", STATIONS), []);
  // Typing a station name still finds the station.
  const { searchAll } = await import("../src/lib/search.ts");
  assert.equal(searchAll("b103", STATIONS, [])[0].station.id, "wgfb");
  assert.equal(searchAll("wjjo", STATIONS, [])[0].station.id, "wjjo");
});

test("each city has its own news, music, and sports, and skipped calls stay out", async () => {
  const { CITIES } = await import("../src/lib/cities.ts");
  const { stationsIn, stationsOn } = await import("../src/lib/stations.ts");
  const ids = new Set(STATIONS.map((s) => s.id));
  for (const dropped of ["wxlp", "kbqb", "kbob"]) {
    assert.equal(ids.has(dropped), false, `${dropped} was not verified`);
  }
  for (const city of CITIES) {
    for (const tab of ["news", "music", "sports"]) {
      assert.ok(
        stationsIn(tab, city.id).some((s) => s.market === city.id),
        `${city.id} needs a local ${tab} station`,
      );
    }
    const dial = stationsOn("fm", city.id).map((s) => s.id);
    assert.ok(dial.length > 0, `${city.id} FM dial is empty`);
    if (city.id !== "chicago") assert.equal(dial.includes("wgn"), false);
  }
  assert.equal(STATIONS.find((s) => s.id === "wgn")?.market, "chicago");
  assert.equal(
    stationsOn("am", "chicago").some((s) => s.id === "wgn"),
    true,
  );
  const { SPONSORS } = await import("../src/lib/sponsors.ts");
  for (const [city, parts] of Object.entries(SPONSORS.featured)) {
    for (const id of Object.values(parts)) {
      const station = STATIONS.find((s) => s.id === id);
      assert.ok(station, `${id} featured in ${city} is missing`);
      assert.equal(station.market, city, `${id} is not in ${city}`);
    }
  }
});
