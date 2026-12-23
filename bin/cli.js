#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { fetchProfile } from "../src/github.js";
import { OPTIONS, parseOptions, renderAll, sampleProfile, snippet } from "../src/index.js";

const flags = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, { type: "string" }]));

function help() {
  const rows = Object.entries(OPTIONS).filter(([k]) => k !== "user")
    .map(([k, o]) => `  --${k.padEnd(10)} ${o.about}`).join("\n");
  return `mootrics: your contribution graph is a pasture, and something is stealing the cows.

  mootrics <login> [options]     draw a real profile (needs GITHUB_TOKEN)
  mootrics --demo [options]      draw a made-up one, no token

${rows}
  --out        Folder for the images. Default: mootrics
  --demo       Use sample data.
  --help       This text.

A token for public data: GITHUB_TOKEN=$(gh auth token) mootrics octocat`;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ...flags, out: { type: "string", default: "mootrics" }, demo: { type: "boolean" }, help: { type: "boolean", short: "h" } },
  });
  const { out, demo, help: wantsHelp, ...raw } = values;
  const login = raw.user || positionals[0];
  if (wantsHelp || (!login && !demo)) {
    console.log(help());
    process.exitCode = wantsHelp ? 0 : 1;
    return;
  }
  const options = parseOptions(raw); // fail on a typo before spending a request
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!demo && !token) throw new Error("Set GITHUB_TOKEN first, or try --demo. With the GitHub CLI: GITHUB_TOKEN=$(gh auth token)");
  const profile = demo ? sampleProfile() : await fetchProfile(login, token);
  const files = renderAll(profile, raw);
  mkdirSync(out, { recursive: true });
  for (const [name, svg] of Object.entries(files)) writeFileSync(join(out, name), svg);
  console.log(`${Object.keys(files).length} images in ${out}\n`);
  if (!demo) console.log(`${snippet(profile.login, options.panels, { look: options })}\n`);
}

main().catch((error) => {
  console.error(`mootrics: ${error.message}`);
  process.exitCode = 1;
});
