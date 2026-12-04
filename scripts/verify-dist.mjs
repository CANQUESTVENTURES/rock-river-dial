#!/usr/bin/env node
/** Fails the build if the Worker output still carries Grok app-builder injection. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const banned = ["grok-app-builder", "extensions.js?", "grok:app_id", "grok-project-id"];
const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(html|js|mjs|json|webmanifest)$/.test(name) && !name.endsWith(".map")) {
      const text = readFileSync(path, "utf8");
      for (const needle of banned) if (text.includes(needle)) hits.push(`${path}: ${needle}`);
    }
  }
}

walk("dist");
if (hits.length) {
  console.error("[verify-dist] Grok injection found in build output:\n" + hits.join("\n"));
  process.exit(1);
}
console.log("[verify-dist] clean: no Grok app-builder injection in dist/");
