import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { publish, run } from "../src/action.js";
import { renderAll, sampleProfile } from "../src/index.js";

let bare;
const git = (...args) => execFileSync("git", args, { cwd: bare, encoding: "utf8" }).trim();
before(() => { bare = mkdtempSync(join(tmpdir(), "mootrics-bare-")); git("init", "-q", "--bare"); });
after(() => rmSync(bare, { recursive: true, force: true }));

test("publishing twice leaves one commit holding only the latest images", () => {
  publish({ "herd-dark.svg": "one", "stars-dark.svg": "gone" }, { url: bare, branch: "mootrics", token: "" });
  publish({ "herd-dark.svg": "two" }, { url: bare, branch: "mootrics", token: "" });
  assert.equal(git("rev-list", "--count", "mootrics"), "1");
  assert.equal(git("ls-tree", "--name-only", "mootrics"), "herd-dark.svg");
  assert.equal(git("show", "mootrics:herd-dark.svg"), "two");
});

/** Puts a branch in the bare repository the way a person would, one commit per file, on top of `from` when there is one. */
function commitByHand(branch, commits, from) {
  const dir = mkdtempSync(join(tmpdir(), "mootrics-hand-"));
  const at = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" });
  try {
    at("init", "-q");
    if (from) { at("fetch", "-q", bare, from); at("checkout", "-q", "-b", branch, "FETCH_HEAD"); } else at("checkout", "-q", "--orphan", branch);
    for (const [message, name, text] of commits) {
      writeFileSync(join(dir, name), text);
      at("add", ".");
      at("-c", "user.name=someone", "-c", "user.email=someone@example.com", "commit", "-q", "-m", message);
    }
    at("push", "-q", bare, `HEAD:refs/heads/${branch}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a branch drawn by something else is left exactly as it was", () => {
  commitByHand("output", [["Add the snake", "snake.svg", "~~~~"], ["Say what this is", "README.md", "My snake. Not drawn by [mootrics]."]]);
  const before = git("rev-parse", "output");
  assert.throws(() => publish({ "a.svg": "one" }, { url: bare, branch: "output", token: "" }), (error) => {
    assert.match(error.message, /^branch: "output" already exists and mootrics did not draw it, so it was left alone\. Set branch to/);
    return true;
  });
  assert.equal(git("rev-parse", "output"), before);
  assert.equal(git("rev-list", "--count", "output"), "2");
});

test("a branch signed by mootrics is replaced even after somebody edited it", () => {
  commitByHand("edited", [["Fix a typo by hand", "README.md", "Drawn by [mootrics](https://github.com/Navesz/mootrics). Hello."]]);
  publish({ "herd-dark.svg": "new" }, { url: bare, branch: "edited", token: "" });
  assert.equal(git("ls-tree", "--name-only", "edited"), "herd-dark.svg");
});

test("work added to a branch mootrics drew is not erased with it", () => {
  const signature = "Drawn by [mootrics](https://github.com/Navesz/mootrics).";
  const everything = Object.keys(renderAll(sampleProfile(), { panels: "all" }));
  publish({ ...Object.fromEntries(everything.map((name) => [name, "v1"])), "README.md": signature }, { url: bare, branch: "drawn", token: "" });
  // The last commit is somebody's, and then it is one that reads like ours: neither may hide the file.
  for (const [branch, name, message] of [["with-notes", "notes.txt", "Fix a typo"], ["with-an-accent", "currículo.md", "Draw the pasture"]]) {
    commitByHand(branch, [["Add my own work", name, "keep"], [message, "herd-dark.svg", "drawn"]], "drawn");
    const before = git("rev-parse", branch);
    assert.throws(() => publish({ "herd-dark.svg": "new" }, { url: bare, branch, token: "" }), { message: new RegExp(`^branch: "${branch}" holds "${name}", which mootrics did not draw, so it was left alone\\. `) });
    assert.equal(git("rev-parse", branch), before);
  }
  // Everything this version can draw is recognised as its own.
  publish({ "herd-dark.svg": "new" }, { url: bare, branch: "drawn", token: "" });
  assert.equal(git("ls-tree", "--name-only", "drawn"), "herd-dark.svg");
});

test("a missing branch is created, and a longer name that ends the same is not mistaken for it", () => {
  commitByHand("old/refs/heads/fresh", [["Someone's work", "notes.txt", "keep"]]);
  publish({ "a.svg": "one" }, { url: bare, branch: "fresh", token: "" });
  assert.equal(git("rev-list", "--count", "fresh"), "1");
  assert.equal(git("show", "old/refs/heads/fresh:notes.txt"), "keep");
});

test("work that lands between the check and the push survives", () => {
  commitByHand("raced", [["Draw the pasture", "herd-dark.svg", "old"]]);
  commitByHand("theirs", [["Someone's work", "notes.txt", "keep"]]);
  // The hook runs inside publish, after it has looked at the branch and before it pushes.
  const hooks = mkdtempSync(join(tmpdir(), "mootrics-hooks-"));
  writeFileSync(join(hooks, "post-commit"), `#!/bin/sh\ngit --git-dir="${bare.replaceAll("\\", "/")}" update-ref refs/heads/raced refs/heads/theirs\n`, { mode: 0o755 });
  const saved = { ...process.env };
  try {
    Object.assign(process.env, { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.hooksPath", GIT_CONFIG_VALUE_0: hooks });
    assert.throws(() => publish({ "a.svg": "new" }, { url: bare, branch: "raced", token: "" }), /Could not push the "raced" branch/);
  } finally {
    process.env = saved;
    rmSync(hooks, { recursive: true, force: true });
  }
  assert.equal(git("show", "raced:notes.txt"), "keep");
});

test("a repository that does not answer is not taken for one without the branch", () => {
  assert.throws(() => publish({ "a.svg": "one" }, { url: join(bare, "nowhere"), branch: "mootrics", token: "" }), /^Error: Could not read the "mootrics" branch: /);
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
