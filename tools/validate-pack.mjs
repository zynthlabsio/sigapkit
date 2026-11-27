#!/usr/bin/env node
// Pack validator CLI (spec Task 10). Validates one or more content pack
// files by reusing the engine's own validation — createSession() runs the
// full Requirement 1.1–1.7 checks, so this tool can never drift from the
// engine's rules.
//
// Usage: node tools/validate-pack.mjs <pack.json> [more packs...]
// Exit code: 0 when every pack is valid, 1 otherwise.
import { readFileSync } from "node:fs";
import { createSession } from "../skeleton/engine/engine.mjs";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Usage: node tools/validate-pack.mjs <pack.json> [more packs...]");
  process.exit(1);
}

let failed = 0;
for (const file of files) {
  try {
    const pack = JSON.parse(readFileSync(file, "utf8"));
    createSession(pack); // validation only; the session is discarded
    console.log(`OK    ${file} — pack '${pack.id}' (${pack.cards.length} cards)`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${file} — ${err.message}`);
  }
}
process.exit(failed === 0 ? 0 : 1);
