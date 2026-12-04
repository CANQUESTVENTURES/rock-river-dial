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

test("dial stations sit inside their band and lock where they say", () => {
  for (const s of STATIONS.filter((x) => !x.web)) {
    const { min, max } = bandLimits(s.band);
    assert.ok(s.freq >= min && s.freq <= max, `${s.id} is off the ${s.band} dial`);
    assert.equal(
      matchStation(s.band, s.freq)?.id,
      s.id,
      `${s.id} does not lock at its own frequency`,
    );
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

test("live-show acts are Jam Bands and the other archives are Archive", () => {
  const jam = ["phish", "dead", "kglw"];
  for (const id of jam) {
    assert.deepEqual(
      STATIONS.find((s) => s.id === id)?.categories,
      ["jam"],
      `${id} must be Jam Bands only`,
    );
  }
  const archive = STATIONS.filter((s) => s.tape && !jam.includes(s.id));
  assert.ok(archive.length >= 9);
  for (const s of archive) {
    assert.deepEqual(s.categories, ["archive"], `${s.id} must be Archive only`);
    assert.ok(
      ["talk", "otr", "comedy", "space"].includes(s.place),
      `${s.id} needs an Archive sub-chip`,
    );
  }
  assert.ok(
    STATIONS.filter((s) => !s.tape).every(
      (s) => !s.categories.some((c) => c === "archive" || c === "jam"),
    ),
  );
});

test("the archive.org index is well formed and only points at allowlisted hosts", async () => {
  const { INDEX_ACTS } = await import("../src/lib/acts.ts");
  const { sampleIndexUrls, yearsFor, showsFor } = await import("../src/lib/tapes.ts");
  for (const act of INDEX_ACTS) {
    const urls = sampleIndexUrls(act, 500);
    assert.ok(urls.length >= 10, `${act} has too few episodes`);
    for (const url of urls)
      assert.match(url, /^https:\/\/archive\.org\/download\/[^/]+\/[^/]+\.mp3$/i);
    assert.equal(new Set(urls).size, urls.length, `${act} has duplicate episodes`);
    const years = await yearsFor(act);
    assert.ok(years.length > 0, `${act} has no years`);
    const shows = await showsFor(act, years[0]);
    assert.ok(shows.length > 0 && shows.every((x) => x.ref && x.label));
  }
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
