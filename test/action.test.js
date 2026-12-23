import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { publish, run } from "../bin/action.js";

let bare;
const git = (...args) => execFileSync("git", args, { cwd: bare, encoding: "utf8" }).trim();
before(() => { bare = mkdtempSync(join(tmpdir(), "mootrics-bare-")); git("init", "-q", "--bare"); });
after(() => rmSync(bare, { recursive: true, force: true }));

test("publishing twice leaves one commit holding only the latest images", () => {
  publish({ "a.svg": "one", "old.svg": "gone" }, { url: bare, branch: "mootrics", token: "" });
  publish({ "a.svg": "two" }, { url: bare, branch: "mootrics", token: "" });
  assert.equal(git("rev-list", "--count", "mootrics"), "1");
  assert.equal(git("ls-tree", "--name-only", "mootrics"), "a.svg");
  assert.equal(git("show", "mootrics:a.svg"), "two");
});

test("refuses to replace a branch that holds someone's work", async () => {
  const saved = { ...process.env };
  try {
    for (const branch of ["main", "gh-pages", "trunk"]) {
      Object.assign(process.env, { INPUT_BRANCH: branch, "INPUT_DEFAULT-BRANCH": "trunk", GITHUB_REPOSITORY: "a/a" });
      await assert.rejects(run(), /would be overwritten/);
    }
  } finally {
    process.env = saved;
  }
});
