import assert from "node:assert/strict";
import test from "node:test";
import { fetchPublic, publicUrl, textUpTo } from "../src/lib/safe-fetch.ts";
import { createLimiter, fromOtherSite, readJson } from "../src/lib/request-guard.ts";
import { STATIONS } from "../src/lib/stations.ts";
import { trackUrl } from "../src/lib/tapes.ts";
import { decodeUserStream, encodeUserStream } from "../src/lib/user-stations.ts";

async function withFetch(fake, run) {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

const post = (headers, body = "{}") =>
  new Request("https://dial.example/api/contact", { method: "POST", headers, body });

test("private, local, and disguised addresses are refused", () => {
  for (const url of [
    "http://127.0.0.1/a.mp3",
    "http://2130706433/a.mp3",
    "http://0x7f000001/a.mp3",
    "http://0177.0.0.1/a.mp3",
    "http://127.1/a.mp3",
    "http://0.0.0.0/a.mp3",
    "http://10.0.0.5/a.mp3",
    "http://172.16.4.4/a.mp3",
    "http://192.168.1.1/a.mp3",
    "http://100.64.0.1/a.mp3",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/a.mp3",
    "http://[::ffff:127.0.0.1]/a.mp3",
    "http://[64:ff9b::7f00:1]/a.mp3",
    "http://[fe80::1]/a.mp3",
    "http://[fd00::1]/a.mp3",
    "http://[2002:7f00:1::]/a.mp3",
    "http://localhost/a.mp3",
    "http://localhost./a.mp3",
    "http://radio.localhost/a.mp3",
    "http://metadata.google.internal/a.mp3",
    "http://router/a.mp3",
    "http://user:pass@radio.example.com/a.mp3",
    "http://radio.example.com:22/a.mp3",
    "http://radio.example.com:6379/a.mp3",
    "ftp://radio.example.com/a.mp3",
    "file:///etc/passwd",
    "javascript:alert(1)",
    `https://radio.example.com/${"a".repeat(500)}`,
  ])
    assert.equal(publicUrl(url), null, `${url} should be refused`);
  assert.equal(publicUrl("https://dial.example/api/air?id=x", "dial.example"), null);
});

test("real stream addresses still pass", () => {
  for (const url of [
    "https://radio.example.com/stream",
    "http://radio.example.com:8000/;",
    "https://stream.example.org:8443/live.aac",
    "http://18.220.54.199:8000/live",
    "http://172.32.0.1/a.mp3",
    "http://[2606:4700::1111]/a.mp3",
  ])
    assert.ok(publicUrl(url), `${url} should pass`);
  for (const s of STATIONS) {
    if (s.stream) assert.ok(publicUrl(s.stream), `${s.id} stream is refused`);
    if (s.feed) assert.ok(publicUrl(s.feed), `${s.id} feed is refused`);
  }
  const url = "http://radio.example.com:8000/live";
  assert.equal(decodeUserStream(encodeUserStream(url)), url);
  assert.equal(decodeUserStream(encodeUserStream("http://169.254.169.254/x")), null);
});

test("a redirect cannot lead to a private address", async () => {
  const asked = [];
  const to = (location) => async (url) => {
    asked.push(url);
    return url.includes("start")
      ? new Response(null, { status: 302, headers: { location } })
      : new Response("audio");
  };
  await withFetch(to("http://127.0.0.1:9099/secret"), () =>
    assert.rejects(fetchPublic("https://radio.example.com/start"), /not allowed/),
  );
  assert.deepEqual(asked, ["https://radio.example.com/start"]);
  await withFetch(to("/live.mp3"), async () => {
    const res = await fetchPublic("https://radio.example.com/start");
    assert.equal(await res.text(), "audio");
  });
  assert.equal(asked.at(-1), "https://radio.example.com/live.mp3");
  await withFetch(to("/start"), () =>
    assert.rejects(fetchPublic("https://radio.example.com/start"), /too many redirects/),
  );
});

test("bodies stop at their limit", async () => {
  assert.equal(await textUpTo(new Response("héllo"), 100), "héllo");
  assert.equal(await textUpTo(new Response("x".repeat(101)), 100), null);
});

test("tape tokens cannot climb out of an allowed folder", () => {
  const token = (url) => Buffer.from(JSON.stringify([url])).toString("base64url");
  assert.equal(trackUrl(token("https://archive.org/download/../services/x.mp3"), 0), null);
  assert.equal(trackUrl(token("https://archive.org/download/%2e%2e/x.mp3"), 0), null);
  assert.ok(trackUrl(token("https://archive.org/download/show/01%20-%20a.mp3"), 0));
});

test("posts from other sites are recognised", () => {
  assert.equal(fromOtherSite(post({ origin: "https://dial.example" })), false);
  assert.equal(fromOtherSite(post({})), false);
  assert.equal(fromOtherSite(post({ origin: "https://evil.example" })), true);
  assert.equal(fromOtherSite(post({ origin: "null" })), true);
  assert.equal(fromOtherSite(post({ "sec-fetch-site": "cross-site" })), true);
});

test("JSON bodies must be declared, small, and well formed", async () => {
  const json = { "content-type": "application/json; charset=utf-8" };
  assert.deepEqual(await readJson(post(json, '{"a":1}'), 100), { a: 1 });
  assert.equal(await readJson(post({ "content-type": "text/plain" }, '{"a":1}'), 100), null);
  assert.equal(await readJson(post(json, `{"a":"${"x".repeat(200)}"}`), 100), null);
  assert.equal(await readJson(post(json, "{"), 100), null);
  assert.equal(await readJson(post(json, "5"), 100), null);
});

test("the limiter counts each visitor and lets go after the window", () => {
  const allow = createLimiter(2, 1000);
  const from = (ip) => post({ "cf-connecting-ip": ip });
  assert.deepEqual(
    [1, 2, 3].map(() => allow(from("a"), 0)),
    [true, true, false],
  );
  assert.equal(allow(from("b"), 0), true);
  assert.equal(allow(from("a"), 1001), true);
});
