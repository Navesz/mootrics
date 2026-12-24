import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { SITE, THEME_NAMES, fieldUrl, newFileUrl, panelsOf, parseOptions, snippet, workflow } from "../src/index.js";
import { fetchPublicProfile } from "../src/public.js";

const decode = (html) => html.replaceAll("&amp;", "&");
const hrefOf = (block) => new URL(decode(block.match(/<a href="([^"]+)">/)[1]));

test("every picture leads to its owner's field, in the theme it was drawn in", () => {
  for (const theme of THEME_NAMES) {
    const look = parseOptions({ theme, animal: "sheep", speed: "2" });
    const url = hrefOf(snippet("octocat", panelsOf(theme), { look }));
    assert.equal(url.origin + url.pathname, SITE);
    assert.equal(url.searchParams.get("u"), "octocat");
    assert.equal(url.searchParams.get("theme") ?? "pasture", theme);
    assert.equal(url.searchParams.get("animal"), theme === "observatory" ? null : "sheep", theme);
    // What the playground reads from its address has to be something it accepts.
    for (const [key, value] of url.searchParams) if (key !== "u") assert.equal(parseOptions({ [key]: value })[key], look[key]);
  }
  assert.equal(hrefOf(snippet("octocat", ["abduction"])).href, `${SITE}?u=octocat`);
});

test("when somebody else is drawn, the images stay in the owner's repository and the link goes to them", () => {
  const block = snippet("owner", ["stars"], { repo: "pages", branch: "moo", user: "guest" });
  assert.ok(block.includes("https://raw.githubusercontent.com/owner/pages/moo/stars-dark.svg"));
  assert.equal(hrefOf(block).searchParams.get("u"), "guest");
  assert.match(block, /alt="guest's repositories/);
});

test("the README shows the block the playground writes", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.equal(readme.split("```html\n")[1].split("\n```")[0], snippet("YOU", ["abduction"]));
});

test("every picture and every playground link in the README works", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const pictures = [...readme.matchAll(/"(docs\/img\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(pictures.length > 30);
  for (const file of pictures) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
  const links = [...readme.matchAll(/<a href="([^"]+\?theme=[^"]+)">.*?theme-(\w+)-phone/g)];
  assert.equal(links.length, 4);
  for (const [, href, theme] of links) {
    const look = parseOptions(Object.fromEntries(new URL(decode(href)).searchParams));
    assert.equal(look.theme, theme);
    assert.equal(decode(href), fieldUrl("", look), "spelled the way the playground spells it");
  }
});

test("the playground's own address keeps what differs from the defaults", () => {
  const look = { ...parseOptions({ theme: "mars", herd: "3" }), panels: ["abduction", "herd"] };
  assert.equal(fieldUrl("a", look, "/x"), "/x?u=a&theme=mars&herd=3&panels=abduction%2Cherd");
  assert.equal(fieldUrl("", parseOptions({}), "/x"), "/x");
});

test("words typed by a person survive the trip through YAML", () => {
  const title = `Ada: "the first" #1 \\ {cow} 'ok'`;
  const file = workflow("ada", { ...parseOptions({ title, headline: "a\tb" }) });
  const line = file.split("\n").find((l) => l.includes("title:"));
  // Double-quoted YAML reads the same escapes as JSON.
  assert.match(line, /^ {10}title: "/);
  assert.equal(JSON.parse(line.slice(line.indexOf(":") + 1)), title);
  assert.ok(file.includes("panels") === false && file.includes("theme") === false, "defaults are left out");
  assert.ok(workflow("ada", parseOptions({ theme: "observatory", panels: "all", animal: "pig" })).includes("with:\n          panels: all\n          theme: observatory\n"));
});

test("the prefilled page is on a branch the repository has", () => {
  const url = new URL(newFileUrl("Platane", { name: "Platane", branch: "master" }, "name: moo + cow\n"));
  assert.equal(url.pathname, "/Platane/Platane/new/master");
  assert.equal(url.searchParams.get("filename"), ".github/workflows/mootrics.yml");
  assert.equal(url.searchParams.get("value"), "name: moo + cow\n");
  assert.equal(new URL(newFileUrl("a", { name: "a", branch: "work/in progress" }, "")).pathname, "/a/a/new/work/in%20progress");
  // A # that is not encoded would cut the file and its name off the address.
  const odd = new URL(newFileUrl("a", { name: "a", branch: "fix#1" }, "x"));
  assert.deepEqual([odd.pathname, odd.hash, odd.searchParams.get("value")], ["/a/a/new/fix%231", "", "x"]);
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const repo = (name, more = {}) => ({ name, fork: false, stargazers_count: 1, pushed_at: "2026-12-01T00:00:00Z", size: 3, language: "Go", default_branch: "main", ...more });
/** Answers by address, so a test only says what differs from an ordinary account. */
const web = ({ days, repos = json([]), user = json({ login: "Octo", name: "Octo" }), profile = json({}, 404) }) => {
  const asked = [];
  return [async (url) => {
    asked.push(url);
    const answer = url.includes("jogruber") ? days ?? json({ total: { lastYear: 5 }, contributions: [{ date: "2026-12-01", count: 5, level: 4 }] })
      : url.includes("/repos?") ? repos : url.includes("/repos/") ? profile : user;
    if (answer instanceof Error) throw answer;
    return answer;
  }, asked];
};
const home = async (answers) => {
  const [fetchImpl, asked] = web(answers);
  return { ...(await fetchPublicProfile("octo", { fetchImpl })).home, asked: asked.length };
};

test("finds the profile repository and its branch, whatever the case and even when it is a fork", async () => {
  assert.deepEqual(await home({ repos: json([repo("other"), repo("octo", { default_branch: "master" })]) }), { found: true, name: "octo", branch: "master", asked: 3 });
  assert.deepEqual(await home({ repos: json([repo("Octo")]) }), { found: true, name: "Octo", branch: "main", asked: 3 });
  assert.deepEqual(await home({ repos: json([repo("Octo", { fork: true, default_branch: "trunk" })]) }), { found: true, name: "Octo", branch: "trunk", asked: 3 });
});

test("says the profile repository is missing only when it is sure", async () => {
  const missing = { found: false, name: "Octo", branch: "main" };
  assert.deepEqual(await home({ repos: json([repo("other")]) }), { ...missing, asked: 3 });
  assert.deepEqual(await home({ repos: json({ message: "rate limit" }, 403) }), { ...missing, found: null, asked: 3 });
  // A full page may be hiding it, so that one is asked for by name.
  const full = () => json(Array.from({ length: 100 }, (_, i) => repo(`r${i}`)));
  assert.deepEqual(await home({ repos: full(), profile: json(repo("octo", { default_branch: "master" })) }), { found: true, name: "octo", branch: "master", asked: 4 });
  assert.deepEqual(await home({ repos: full() }), { ...missing, asked: 4 });
  assert.deepEqual(await home({ repos: full(), profile: new Error("offline") }), { ...missing, found: null, asked: 4 });
});

test("a profile read from a browser has the shape the renderer works on", async () => {
  const [fetchImpl] = web({ repos: json([repo("cow", { language: "Rust", size: 2 }), repo("copy", { fork: true }), repo("notes", { language: null, pushed_at: null, created_at: "2026-01-01T00:00:00Z" })]) });
  const p = await fetchPublicProfile("octo", { fetchImpl });
  assert.deepEqual([p.login, p.total, p.partial], ["Octo", 5, false]);
  assert.deepEqual(p.repos, [
    { name: "cow", stars: 1, pushedAt: "2026-12-01T00:00:00Z", size: 2048, languages: [{ name: "Rust", size: 2049, color: "#dea584" }] },
    { name: "notes", stars: 1, pushedAt: "2026-01-01T00:00:00Z", size: 3072, languages: [] },
  ]);
  const [limited] = web({ repos: json({}, 403), user: new Error("offline") });
  assert.deepEqual(await fetchPublicProfile("octo", { fetchImpl: limited }).then((q) => [q.login, q.partial, q.repos]), ["octo", true, []]);
  const [nobody] = web({ days: json({}, 404) });
  await assert.rejects(fetchPublicProfile("octo", { fetchImpl: nobody }), /no user called "octo"/);
  const [down] = web({ days: json({}, 500) });
  await assert.rejects(fetchPublicProfile("octo", { fetchImpl: down }), /not answering right now/);
});
