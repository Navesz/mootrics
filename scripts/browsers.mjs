// Looks at the images and the playground in Chromium, Firefox and WebKit. CI runs it on every pull request.
// Playwright is only here, never in package.json. To run it yourself:
//   npm install --no-save playwright && npx playwright install && node --test scripts/browsers.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { renderAll, sampleProfile } from "../src/index.js";
import { textWidth } from "../src/pixel.js";
import { capitals } from "../src/util.js";

const playwright = createRequire(import.meta.url)("playwright"); // require() also honours NODE_PATH
const ENGINES = ["chromium", "firefox", "webkit"];
const root = fileURLToPath(new URL("..", import.meta.url));
const shots = process.env.SHOTS ?? `${root}/.shots`;
const now = Date.UTC(2026, 11, 20);

/** Share of the pixels that may differ from Chromium. Squares have to match; the few words in `stars` may not. */
const LIMIT = { squares: 0.001, words: 0.02 };
/** The channel difference, out of 255, from which a pixel counts as different. */
const VISIBLE = 48;

const browsers = {};
let server;
before(async () => {
  mkdirSync(shots, { recursive: true });
  for (const name of ENGINES) browsers[name] = await playwright[name].launch();
  server = spawn(process.execPath, [`${root}/scripts/serve.mjs`], { env: { ...process.env, PORT: "8798" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok, no) => { server.stdout.once("data", ok); server.once("exit", () => no(new Error("the playground did not start"))); });
});
after(async () => {
  server?.kill();
  for (const browser of Object.values(browsers)) await browser.close();
});

const uri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
/** The still a person with reduced motion sees. Playwright cannot ask for it inside an <img>, so the rule is applied for good. */
function freeze(svg) {
  const still = svg.replace("@media (prefers-reduced-motion:reduce){*{animation:none!important}}", "*{animation:none!important}");
  assert.notEqual(still, svg, "the reduced-motion rule is missing");
  return still;
}

/** Shows an image the way GitHub does, through <img>, and photographs it. A broken one never decodes. */
async function photograph(page, svg) {
  await page.setContent(`<body style="margin:0;background:#0d1117"><img style="display:block" src="${uri(svg)}">`);
  const size = await page.evaluate(async () => { const i = document.images[0]; await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
  assert.deepEqual(size, svg.match(/width="(\d+)" height="(\d+)"/).slice(1).map(Number));
  return page.locator("img").screenshot();
}

/** The comparison runs on a canvas in Chromium, which saves a dependency on an image library. */
const difference = (page, a, b) => page.evaluate(async ([urls, visible]) => {
  const [x, y] = await Promise.all(urls.map(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const pen = canvas.getContext("2d");
    pen.drawImage(image, 0, 0);
    return pen.getImageData(0, 0, image.width, image.height).data;
  }));
  if (x.length !== y.length) return 1;
  let count = 0;
  for (let i = 0; i < x.length; i += 4) {
    if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > visible) count++;
  }
  return count / (x.length / 4);
}, [[a, b].map((png) => `data:image/png;base64,${png.toString("base64")}`), VISIBLE]);

test("the README's images load everywhere, and the pasture looks the same", async (t) => {
  const files = readdirSync(`${root}/docs/img`).filter((f) => f.endsWith(".svg") && f !== "social.svg");
  const pages = {};
  for (const name of ENGINES) pages[name] = await browsers[name].newPage({ viewport: { width: 900, height: 500 } });
  const judge = await browsers.chromium.newPage();
  const tooFar = [];
  for (const file of files) {
    const svg = freeze(readFileSync(`${root}/docs/img/${file}`, "utf8"));
    const png = {};
    for (const name of ENGINES) png[name] = await photograph(pages[name], svg);
    const [firefox, webkit] = [await difference(judge, png.chromium, png.firefox), await difference(judge, png.chromium, png.webkit)];
    t.diagnostic(`${file.padEnd(36)} firefox ${(firefox * 100).toFixed(2)}%  webkit ${(webkit * 100).toFixed(2)}%`);
    // The observatory is set in the reader's own fonts, which every engine draws its own way.
    const limit = file.startsWith("observatory") ? 1 : svg.includes("<text") ? LIMIT.words : LIMIT.squares;
    if (Math.max(firefox, webkit) > limit) {
      tooFar.push(file);
      for (const name of ENGINES) writeFileSync(`${shots}/${file}-${name}.png`, png[name]);
    }
  }
  for (const page of [...Object.values(pages), judge]) await page.close();
  assert.deepEqual(tooFar, [], "drawn differently, see .shots");
});

test("a name in any alphabet stays inside its slot", async (t) => {
  const names = ["Владимир", "Щербаковский Юрий", "山田太郎", "محمد عبد الله", "გიორგი მელაძე", "अमिताभ बच्चन", "ராஜேஷ் குமார்", "Γιώργος Παπαδόπουλος",
    // As wide as letters get, and a whole sentence in one character.
    "ШЩЖЮМФ ШЮЩЫ", "ЉЊ ЊЉЉЊ", "ÆŒÆŒ ЖÆŒ", "\ufdfd Ahmad"];
  const score = 440 - 14 - textWidth("853") - 8 - textWidth("SCORE") - 20;
  // Where the room each panel gives a name ends.
  const slots = {
    "pasture stars-dark.svg": 420, "pasture stars-phone-light.svg": 420, "pasture abduction-dark.svg": 314, "pasture abduction-phone-light.svg": score,
    "observatory stars-dark.svg": 552, "observatory stars-phone-light.svg": 420,
  };
  for (const engine of ENGINES) {
    const page = await browsers[engine].newPage({ viewport: { width: 900, height: 500 } });
    for (const name of names) {
      const drawn = { pasture: "abduction, stars", observatory: "stars" };
      for (const theme of Object.keys(drawn)) drawn[theme] = renderAll({ ...sampleProfile(), name }, { theme, panels: drawn[theme], title: name }, { now });
      for (const [slot, limit] of Object.entries(slots)) {
        const [theme, file] = slot.split(" ");
        // The pixel font takes that sentence for an ornament and leaves it out.
        if (theme === "pasture" && name.startsWith("\ufdfd")) continue;
        await page.setContent(`<body style="margin:0">${drawn[theme][file]}`);
        const box = await page.evaluate((word) => {
          const text = [...document.querySelectorAll("text")].find((el) => el.textContent.trim() === word);
          const b = text?.getBBox();
          return b && { left: b.x, right: b.x + b.width };
        }, capitals(name));
        assert.ok(box, `${engine}: ${slot} does not show ${name} whole`);
        assert.ok(box.left >= 8 && box.right <= limit, `${engine}: ${name} runs from ${box.left} to ${box.right} in ${slot}, which ends at ${limit}`);
        if (slot === "pasture stars-dark.svg") t.diagnostic(`${engine.padEnd(9)} ${name}: ends at ${Math.round(box.right)} of ${limit}`);
      }
    }
    await page.close();
  }
});

test("people who ask for less motion get a still picture", async () => {
  const svg = readFileSync(`${root}/docs/img/abduction-dark.svg`, "utf8");
  const moves = async (browser) => {
    // null leaves the browser's own setting alone. Playwright's emulation never reaches an SVG inside an <img>.
    const context = await browser.newContext({ viewport: { width: 900, height: 320 }, reducedMotion: null });
    const page = await context.newPage();
    const first = await photograph(page, svg);
    await page.waitForTimeout(1500);
    const second = await page.locator("img").screenshot();
    await context.close();
    return !first.equals(second);
  };
  for (const name of ENGINES) assert.ok(await moves(browsers[name]), `${name}: nothing moves, so this test would prove nothing`);
  const asked = {
    chromium: { args: ["--force-prefers-reduced-motion"] },
    firefox: { firefoxUserPrefs: { "ui.prefersReducedMotion": 1 } },
  };
  for (const [name, options] of Object.entries(asked)) {
    const browser = await playwright[name].launch(options);
    try { assert.ok(!(await moves(browser)), `${name}: still moving`); } finally { await browser.close(); }
  }
});

// --- the playground, with the two services it reads answered from here --------------------
const { days } = sampleProfile();
const repo = (name, branch = "main") => ({ name, fork: false, stargazers_count: 3, pushed_at: "2026-12-19T00:00:00Z", size: 40, language: "Go", default_branch: branch });
const PEOPLE = { Platane: [repo("snake"), repo("platane", "master")], fresh: [repo("notes")], octofarmer: [repo("octofarmer")] };
async function answer(route) {
  const { hostname, pathname } = new URL(route.request().url());
  const send = (body, status = 200) => route.fulfill({ status, json: body, headers: { "access-control-allow-origin": "*" } });
  const login = Object.keys(PEOPLE).find((p) => pathname.split("/").includes(p));
  if (hostname === "github-contributions-api.jogruber.de" && login) return send({ total: { lastYear: 853 }, contributions: days });
  if (hostname === "api.github.com" && pathname.endsWith("/repos")) return send(PEOPLE[login]);
  if (hostname === "api.github.com") return send({ login, name: login });
  throw new Error(`nobody expected a request to ${hostname}`);
}

for (const engine of ENGINES) {
  for (const [screen, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
    test(`the playground works in ${engine}, ${screen}`, async () => {
      const context = await browsers[engine].newContext({ viewport: { width, height } });
      const page = await context.newPage();
      const problems = [];
      page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
      page.on("pageerror", (e) => problems.push(String(e)));
      await page.route((url) => url.protocol.startsWith("http") && url.hostname !== "localhost", (route) => answer(route).catch((e) => { problems.push(e.message); return route.abort(); }));
      const text = (selector) => page.locator(selector).innerText();
      const settled = () => page.waitForFunction(() => /grass/.test(document.querySelector("#status").textContent) && !document.querySelector("#preview.busy"));
      const search = async (login) => {
        await page.focus("#login");
        await page.fill("#login", login);
        await page.keyboard.press("Enter");
        await page.waitForFunction((who) => new URL(location).searchParams.get("u") === who, login);
        await settled();
      };
      try {
        // Somebody clicked the picture on octofarmer's profile.
        await page.goto("http://localhost:8798/?u=octofarmer&theme=mars&animal=sheep");
        await settled();
        assert.match(await text("h1"), /This is octofarmer\u2019s field\.\s+Now see yours\./);
        assert.equal(await page.inputValue("#login"), "");
        assert.ok(await page.isChecked("[name=theme][value=mars]") && await page.isChecked("[name=animal][value=sheep]"));
        assert.match(await page.textContent("#readme"), /YOUR-USERNAME\/YOUR-USERNAME/, "a visitor is not handed somebody else's address");
        await page.click("#new-file");
        assert.match(await text("#status"), /Type your username first/);
        assert.equal(await page.evaluate(() => document.activeElement.id), "login");
        assert.equal(context.pages().length, 1);

        // They type their own name. Their profile repository uses master.
        await search("Platane");
        assert.match(await text("h1"), /Your contribution graph is a pasture/);
        assert.match(await page.getAttribute("#new-file", "href"), /^https:\/\/github\.com\/Platane\/platane\/new\/master\?filename=/);
        assert.match(await text("#repo"), /ready: Platane\/platane/);
        assert.match(await page.textContent("#readme"), /^<a href="https:\/\/navesz\.github\.io\/mootrics\/\?u=Platane&amp;theme=mars&amp;animal=sheep">/);

        // A reload is still them, not a visitor to their own field.
        await page.reload();
        await settled();
        assert.match(await text("h1"), /Your contribution graph is a pasture/);
        assert.equal(await page.inputValue("#login"), "Platane");

        // Somebody without a profile repository is told to make it first.
        await search("fresh");
        assert.match(await text("#repo"), /You do not have a public repository called fresh\/fresh yet/);
        assert.equal(await page.locator("#repo .missing a").getAttribute("href"), "https://github.com/new?name=fresh");

        // The quiet theme brings its own words and images.
        assert.ok(!(await page.isVisible("#subline")), "the pasture has no use for a small line");
        await page.locator("label.chip", { hasText: "Observatory" }).click();
        await page.locator("label.chip", { hasText: "Weeks" }).click();
        await page.fill("#subline", "a bias for shipping: cows");
        assert.match(await page.textContent("#workflow"), /panels: stars, rhythm|panels: rhythm, stars/);
        assert.match(await page.textContent("#workflow"), /subline: "a bias for shipping: cows"/);
        const widths = await page.evaluate(() => Promise.all([...document.querySelectorAll("#preview img")].map((i) => i.decode().then(() => i.naturalWidth))));
        assert.deepEqual(widths, width > 600 ? [880, 880] : [440, 440]);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page scrolls sideways");
        assert.deepEqual(problems, []);
      } catch (error) {
        await page.screenshot({ path: `${shots}/playground-${engine}-${screen}.png`, fullPage: true });
        throw error;
      } finally {
        await context.close();
      }
    });
  }
}
