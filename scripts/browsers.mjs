// Looks at the images and the playground in Chromium, Firefox and WebKit. CI runs it on every pull request.
// Playwright is only here, never in package.json. To run it yourself:
//   npm install --no-save playwright && npx playwright install && node --test scripts/browsers.mjs
// For one part of it: ENGINES=chromium node --test --test-name-pattern="keyboard in chromium" scripts/browsers.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { renderAll, sampleProfile } from "../src/index.js";
import { textWidth } from "../src/pixel.js";
import { still } from "../src/share.js";
import { capitals } from "../src/util.js";

const playwright = createRequire(import.meta.url)("playwright"); // require() also honours NODE_PATH
const ENGINES = (process.env.ENGINES ?? "chromium,firefox,webkit").split(",");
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
  assert.notEqual(still(svg), svg, "the reduced-motion rule is missing");
  return still(svg);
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
/** `down` is a day on which the calendar service is not there, and `limited` one on which GitHub has had enough of this network. */
async function answer(route, { down = false, limited = false } = {}) {
  const { hostname, pathname } = new URL(route.request().url());
  if (down && hostname === "github-contributions-api.jogruber.de") return route.abort();
  const send = (body, status = 200) => route.fulfill({ status, json: body, headers: { "access-control-allow-origin": "*" } });
  const login = Object.keys(PEOPLE).find((p) => pathname.split("/").includes(p));
  if (limited && hostname === "api.github.com") return send({ message: "API rate limit exceeded" }, 403);
  if (hostname === "github-contributions-api.jogruber.de" && login) return send({ total: { lastYear: 853 }, contributions: days });
  if (hostname === "api.github.com" && pathname.endsWith("/repos")) return send(PEOPLE[login]);
  if (hostname === "api.github.com") return send({ login, name: login });
  throw new Error(`nobody expected a request to ${hostname}`);
}

/** A page of the playground that answers its two services from here and notes everything that goes wrong. */
async function visit(engine, address, { down, limited, ...options } = {}) {
  const context = await browsers[engine].newContext(options);
  const page = await context.newPage();
  const problems = [];
  const expected = down ? /ERR_FAILED|NetworkError|CORS|access control/i : limited ? /403/ : null;
  page.on("console", (m) => m.type() === "error" && !expected?.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));
  await page.route((url) => url.protocol.startsWith("http") && url.hostname !== "localhost", (route) => answer(route, { down, limited }).catch((e) => { problems.push(e.message); return route.abort(); }));
  await page.addInitScript(() => {
    // A canvas ignores a colour it does not know and paints with the last one, so a missing colour would go unseen.
    for (const name of ["fillStyle", "strokeStyle"]) {
      const { set, get } = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, name);
      Object.defineProperty(CanvasRenderingContext2D.prototype, name, { get, set(value) { if (value === undefined || /undefined|NaN/.test(value)) throw new Error(`${name} is ${value}`); set.call(this, value); } });
    }
    // Where a link goes, without a clipboard or a phone to look at.
    window.sent = [];
    navigator.share = async ({ text, url }) => { window.sent.push(`${text} ${url}`); };
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => { window.sent.push(text); } } });
    // The finger below is made by hand, so there is no pointer a browser could capture for it.
    const capture = Element.prototype.setPointerCapture;
    Element.prototype.setPointerCapture = function (id) { if (id !== 7) capture.call(this, id); };
  });
  await page.goto(`http://localhost:8798/${address}`);
  return { context, page, problems };
}
/** The size of a saved PNG, and how many colours it has when Chromium looks at it. */
async function inspect(download) {
  const png = readFileSync(await download.path());
  assert.equal(png.toString("latin1", 1, 4), "PNG");
  const page = await browsers.chromium.newPage();
  const colours = await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const pen = canvas.getContext("2d");
    pen.drawImage(image, 0, 0);
    // One row through the title, one through the picture, one through the address.
    return [130, 700, image.height - 105].map((y) => new Set(new Uint32Array(pen.getImageData(0, y, image.width, 1).data.buffer)).size);
  }, `data:image/png;base64,${png.toString("base64")}`);
  await page.close();
  return { name: download.suggestedFilename(), width: png.readUInt32BE(16), height: png.readUInt32BE(20), colours };
}
/** A dialog is gone a moment before it says so, and the page tidies up after it when it does. */
const closed = async (page) => { await page.waitForSelector("#game", { state: "hidden" }); await page.waitForSelector("html:not(.playing)"); };
const press = async (page, button) => { const [download] = await Promise.all([page.waitForEvent("download"), page.click(button)]); return inspect(download); };
const finger = (page) => (type, x, y) => page.evaluate(([kind, clientX, clientY]) => document.querySelector("#pasture").dispatchEvent(new PointerEvent(kind, {
  pointerId: 7, pointerType: "touch", clientX, clientY, bubbles: true, cancelable: true, button: kind === "pointermove" ? -1 : 0, buttons: kind === "pointerup" ? 0 : 1,
})), [type, x, y]);

for (const engine of ENGINES) {
  test(`a picture of a field can be saved and its link passed on in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "?u=octofarmer&theme=mars", { viewport: { width: 390, height: 844 } });
    try {
      await page.waitForFunction(() => /grass/.test(document.querySelector("#status").textContent));
      for (const [chips, height] of [[[], 1260], [["Languages", "Weeks"], 1700]]) {
        for (const chip of chips) await page.locator("label.chip", { hasText: chip }).click();
        const saved = await press(page, "#save-picture");
        assert.equal(saved.name, "mootrics-octofarmer.png");
        assert.equal(saved.width, 2400);
        assert.ok(saved.height >= height, String(saved.height));
        saved.colours.forEach((n, i) => assert.ok(n > 1, `row ${i} is blank`));
      }
      await page.click("#copy-link");
      await page.waitForFunction(() => window.sent.length === 1);
      assert.match((await page.evaluate(() => window.sent))[0], /\?u=octofarmer&theme=mars&panels=/);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  for (const [hands, viewport] of [["the keyboard", { width: 1440, height: 900 }], ["the keyboard, on a narrow window", { width: 390, height: 844 }], ["the mouse", { width: 1920, height: 1080 }], ["one finger", { width: 390, height: 844 }]]) {
    test(`a round can be played from start to end with ${hands} in ${engine}`, async (t) => {
      const touch = hands === "one finger";
      const mouse = hands === "the mouse";
      const { context, page, problems } = await visit(engine, "favicon.svg", { viewport, hasTouch: touch });
      const shot = (name) => page.screenshot({ path: `${shots}/game-${engine}-${touch ? "touch" : mouse ? "mouse" : "keys"}-${viewport.width}-${name}.png` });
      const note = () => page.textContent("#game-status");
      try {
        // The page's own clock is wound by hand from here on, so 45 seconds take as long as they take to draw.
        await page.clock.install({ time: now });
        await page.goto("http://localhost:8798/?u=octofarmer&animal=pig&beat=9");
        await page.waitForSelector("#game[open]");
        assert.match(await page.textContent("h1"), /A friend says they stole 9 contributions from octofarmer\. Take more\./);
        await page.clock.runFor(300);
        assert.match(await note(), /^Rob octofarmer\. Beat 9\. .* Mind the dog\. The clock starts with your first beam\.$/);
        await shot("start");
        const touches = finger(page);
        for (let i = 0; i < 40 && await page.isHidden("#ending"); i++) {
          if (touch) {
            // Every third time on the small year under the field, which reaches all of it.
            const [x, y] = [viewport.width * [0.2, 0.7, 0.5, 0.85, 0.35][i % 5], viewport.height * (i % 3 === 2 ? 0.82 : 0.62)];
            await touches("pointerdown", x, y);
            await page.clock.runFor(2600);
            await touches("pointerup", x, y);
            await page.clock.runFor(100);
          } else if (mouse) {
            await page.mouse.move(viewport.width * [0.2, 0.7, 0.5, 0.85, 0.35][i % 5], viewport.height * 0.6);
            await page.clock.runFor(600);
            await page.mouse.down();
            await page.clock.runFor(2100);
            await page.mouse.up();
            await page.clock.runFor(50);
          } else {
            const way = Math.floor(i / 3) % 2 ? "ArrowLeft" : "ArrowRight";
            await page.keyboard.down(way);
            await page.clock.runFor(500);
            await page.keyboard.up(way);
            await page.keyboard.down("Space");
            await page.clock.runFor(2200);
            // Still held when the round is over, the way an excited thumb would.
            if (await page.isHidden("#ending")) await page.keyboard.up("Space");
          }
          if (i === 3) {
            await shot("middle");
            // A tab that goes to the back, or a window that loses the keyboard.
            await page.evaluate((away) => {
              if (!away) return dispatchEvent(new Event("blur"));
              Object.defineProperty(document, "hidden", { value: true, configurable: true });
              document.dispatchEvent(new Event("visibilitychange"));
              delete document.hidden;
            }, touch);
            assert.equal(await note(), "Paused.");
            const still = await page.evaluate(() => document.querySelector("#pasture").toDataURL());
            await page.clock.runFor(5000);
            assert.equal(await page.evaluate(() => document.querySelector("#pasture").toDataURL()), still, "it plays on while paused");
            if (touch) { await touches("pointerdown", 100, 400); await touches("pointerup", 100, 400); } else await page.keyboard.press("p");
            assert.equal(await note(), "");
          }
        }
        assert.ok(await page.isVisible("#ending"), "the round never ended");
        await page.keyboard.up("Space");
        assert.ok(await page.isVisible("#ending"), "letting go of the space bar started another round");
        await page.clock.runFor(1500);
        const focus = await page.evaluate(() => [document.activeElement.id, matchMedia("(pointer: coarse)").matches ? "ending" : "again"]);
        assert.equal(focus[0], focus[1]);
        await shot("end");
        const score = Number((await page.getAttribute("#ending-score svg", "aria-label")).replace(",", ""));
        assert.ok(score > 0, "forty tries and nothing taken");
        assert.match(await page.textContent("#ending-line"), /stolen from octofarmer\. That is \d+% of the year\./);
        assert.match(await page.textContent("#ending-more"), score > 9 ? /You beat the 9 you were sent/ : score === 9 ? /The same 9 you were sent/ : /short of beating the 9/);
        t.diagnostic(`${engine}, ${hands}: ${score} of 853`);

        const saved = await press(page, "#keep");
        assert.equal(saved.name, `mootrics-octofarmer-${score}.png`);
        assert.equal(saved.width, 2400);
        saved.colours.forEach((n, i) => assert.ok(n > 1, `row ${i} of the picture is blank`));
        await page.click("#dare");
        await page.waitForFunction(() => window.sent.length === 1);
        assert.equal((await page.evaluate(() => window.sent))[0], `I stole ${score} contributions from octofarmer. Beat me: http://localhost:8798/?u=octofarmer&animal=pig&beat=${score}`);

        // Another go, and out of it with the key every dialog has.
        await page.click("#again");
        assert.ok(await page.isHidden("#ending"));
        await page.keyboard.press("Escape");
        await closed(page);
        assert.equal(await page.evaluate(() => document.activeElement.id), "play");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page scrolls sideways");
        assert.deepEqual(problems, []);
      } catch (error) {
        await shot("failed");
        throw error;
      } finally { await context.close(); }
    });
  }

  test(`with the calendar service away there is still a field to fly over in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "?u=octofarmer&beat=50", { viewport: { width: 1440, height: 900 }, down: true });
    try {
      await page.waitForFunction(() => /made up, and you can still fly over it/.test(document.querySelector("#status").textContent));
      assert.ok(await page.isHidden("#game"), "a dare opened on a field it was not about");
      assert.match(await page.textContent("h1"), /Something is stealing the cows/);
      await page.click("#play");
      await page.waitForSelector("#game[open]");
      await page.click("#leave");
      await page.waitForSelector("#game", { state: "hidden" });
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`a dare that makes no sense is not repeated in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "?u=octofarmer&beat=9999999", { viewport: { width: 390, height: 844 } });
    const h1 = () => page.textContent("h1");
    const lines = () => page.evaluate(() => document.querySelector("#game-status").textContent);
    try {
      // More than the whole year. The field is still there to play on, without a number that is not true.
      await page.waitForSelector("#game[open]");
      assert.match(await h1(), /This is octofarmer\u2019s field\. Now see yours\./);
      assert.match(await lines(), /^Rob octofarmer in 45 seconds\. /);
      assert.match(await page.textContent("#status"), /The score in the link is more than that, so it was left out\./);
      assert.equal(await page.evaluate(() => location.search), "?u=octofarmer");

      // Everything there is can be matched and not beaten.
      await page.goto("http://localhost:8798/?u=octofarmer&beat=853");
      await page.waitForSelector("#game[open]");
      assert.match(await h1(), /A friend says they took everything from octofarmer\. Match it\./);
      assert.match(await lines(), /^Rob octofarmer\. Take all 853\. /);

      // No such name, so nobody's score, and no game that starts by itself over the next field somebody asks for.
      for (const more of ["beat=50", "play=1"]) {
        await page.goto(`http://localhost:8798/?u=bad..name&${more}`);
        assert.match(await page.textContent("#status"), /not a GitHub username/);
        assert.match(await h1(), /Something is stealing the cows/);
        assert.doesNotMatch(await page.evaluate(() => location.search), /beat|bad/);
        await page.fill("#login", "octofarmer");
        await page.keyboard.press("Enter");
        await page.waitForFunction(() => /grass/.test(document.querySelector("#status").textContent));
        assert.ok(await page.isHidden("#game"), "the game opened by itself");
      }
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`going back leaves the game and not the page in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "favicon.svg", { viewport: { width: 390, height: 844 } });
    const steps = () => page.evaluate(() => history.length);
    const open = async () => { await page.click("#play"); await page.waitForSelector("#game[open]"); };
    const search = () => page.evaluate(() => location.search);
    try {
      await page.goto("http://localhost:8798/?u=octofarmer&theme=mars");
      await page.waitForFunction(() => /grass/.test(document.querySelector("#status").textContent));
      await open();
      const most = await steps();
      await page.evaluate(() => history.back());
      await closed(page);
      assert.equal(await search(), "?u=octofarmer&theme=mars");
      assert.equal(await page.evaluate(() => document.activeElement.id), "play");
      // However often somebody plays, one step back from the page is still the page before it.
      for (const leave of [() => page.click("#leave"), () => page.keyboard.press("Escape"), () => page.click("#leave")]) { await open(); await leave(); await closed(page); }
      assert.equal(await steps(), most);
      await Promise.all([page.waitForURL("**/favicon.svg"), page.evaluate(() => history.back())]);

      // A dare survives a reload in the middle of a round, and leaving it for a field of one's own ends it.
      await page.goto("http://localhost:8798/?u=octofarmer&beat=50");
      await page.waitForSelector("#game[open]");
      await page.reload();
      await page.waitForSelector("#game[open]");
      assert.match(await page.textContent("#game-status"), /Beat 50/);
      await page.click("#leave");
      await closed(page);
      assert.equal(await search(), "?u=octofarmer&beat=50");
      await open();
      await page.evaluate(() => document.querySelector("#yours").click());
      await closed(page);
      assert.equal(await search(), "?u=octofarmer");
      assert.equal(await page.evaluate(() => document.activeElement.id), "login");
      assert.match(await page.textContent("h1"), /This is octofarmer\u2019s field/);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`a picture never says there are no repositories when GitHub did not list them in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "?u=octofarmer&panels=abduction,herd,stars", { viewport: { width: 1440, height: 900 }, limited: true });
    const status = () => page.textContent("#status");
    try {
      await page.waitForFunction(() => /rate limiting/.test(document.querySelector("#status").textContent));
      const saved = await press(page, "#save-picture");
      assert.equal(saved.height, 1260, "one picture in the frame");
      assert.match(await status(), /so the picture was saved without Languages and Repositories\./);
      await page.locator("label.chip", { hasText: "Observatory" }).click();
      let downloads = 0;
      page.on("download", () => downloads++);
      await page.waitForFunction(() => document.querySelector("#save-picture").textContent === "Save picture");
      await page.click("#save-picture");
      await page.waitForFunction(() => document.querySelector("#save-picture").textContent === "Not saved");
      assert.match(await status(), /a picture of Repositories and Languages would be wrong\. Pick another image/);
      assert.equal(downloads, 0);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`a phone held sideways has room for the whole game in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "favicon.svg", { viewport: { width: 844, height: 390 } });
    const small = () => page.evaluate(() => [...document.querySelectorAll("#leave, #ending button")].filter((b) => b.checkVisibility()).flatMap((b) => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth ? [] : [`${b.id} at ${innerWidth}x${innerHeight}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`];
    }));
    try {
      await page.clock.install({ time: now });
      await page.goto("http://localhost:8798/?play=1");
      await page.waitForSelector("#game[open]");
      await page.keyboard.down("Space");
      for (let i = 0; i < 60 && await page.isHidden("#ending"); i++) await page.clock.runFor(1000);
      await page.keyboard.up("Space");
      await page.clock.runFor(1500);
      assert.ok(await page.isVisible("#ending"), "the round never ended");
      const poor = [];
      for (const [width, height] of [[844, 390], [667, 331], [568, 320], [480, 300], [320, 568], [390, 844], [1440, 900], [1920, 1080]]) {
        await page.setViewportSize({ width, height });
        await page.clock.runFor(100);
        poor.push(...await small());
        if (width === 667) await page.screenshot({ path: `${shots}/game-${engine}-sideways-end.png` });
      }
      assert.deepEqual(poor, []);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`the game holds still for people who ask for less motion in ${engine}`, async () => {
    const moves = async (reducedMotion) => {
      const { context, page, problems } = await visit(engine, "?play=1", { viewport: { width: 1000, height: 700 }, reducedMotion });
      try {
        await page.waitForSelector("#game[open]");
        const look = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => ok(document.querySelector("#pasture").toDataURL()))));
        await page.waitForTimeout(500);
        const first = await look();
        await page.waitForTimeout(700);
        const second = await look();
        assert.deepEqual(problems, []);
        return first !== second;
      } finally { await context.close(); }
    };
    assert.ok(await moves("no-preference"), "nothing moves, so this test would prove nothing");
    assert.ok(!(await moves("reduce")), "still moving");
  });

  test(`the bar at the top has room for all it says in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "", { viewport: { width: 800, height: 600 } });
    try {
      const tight = await page.evaluate(async () => {
        const [{ Scene, HUD }, { Observatory }, { WORDS, goal }, game, { buildModel, sampleProfile }, { resolveTheme }] = await Promise.all(
          ["/scene.js", "/observatory.js", "/play.js", "/src/game.js", "/src/index.js", "/src/themes.js"].map((file) => import(file)));
        const login = "a-very-long-login-of-39-characters-okay";
        const model = buildModel({ ...sampleProfile(), login });
        const field = { ...game.plant(model), total: 99_999 };
        const goals = [0, 412, 99_998, 99_999].flatMap((beat) => [login, "torvalds", "a made-up farm"].map((login) => goal({ login, beat, total: field.total })));
        const poor = [];
        for (const [Place, theme] of [[Scene, "pasture"], [Observatory, "observatory"]]) {
          const scene = new Place(document.createElement("canvas"), { theme: resolveTheme(theme, "dark"), animal: "cow", model, field });
          const round = game.newRound(field);
          const [animal] = round.herd.filter((a) => a.prize);
          const events = [{ type: "taken", animal }, { type: "bite" }, { type: "drop", why: "swung out", animal }, { type: "hurry" }, { type: "time" }];
          const inBar = [];
          const { write } = scene;
          scene.write = (text, x, y, options) => { const w = write.call(scene, text, x, y, options); inBar.push({ text, from: x, to: x + w }); return w; };
          // The narrowest phones, and the narrowest window with a name in the bar.
          for (const [w, h, ratio] of [[320, 844, 3], [360, 844, 3], [360, 780, 3], [320, 568, 2], [844, 390, 3], [568, 320, 2], [900, 700, 1], [1366, 625, 1], [1440, 900, 1]]) {
            scene.resize(w, h, ratio);
            const check = (whole) => {
              const lines = scene.lines();
              const said = `${theme} ${w}x${h}: ${lines.map((l) => l.text).join(" / ")}`;
              if (!lines.length || lines.some((l) => scene.wide(l.text) > scene.W - 8)) poor.push(`${said} is too wide`);
              if (whole && lines.some((l) => !l.lead && l.text.endsWith("\u2026"))) poor.push(`${said} is cut`);
              // The dome ends 34 above the hatch.
              if (HUD + 14 * lines.length + 6 > scene.hatch - 34) poor.push(`${said} covers the ship`);
            };
            for (const event of events) {
              scene.hear({ ...round, events: [event] });
              check(true);
              // Trying again on the spot is what a beginner does and what the dog waits for, so the bar says to leave.
              if (event.type === "bite" && !/Fly off/.test(scene.lines().map((l) => l.text).join(" "))) poor.push(`${theme} ${w}x${h}: a bite with no way out`);
            }
            for (const hands of Object.values(WORDS)) for (const words of Object.values(hands)) {
              const mine = words.map((text) => text.replace("GUARD", scene.voice.guard));
              for (const lead of [[], ...goals]) { scene.tell(mine, { lead }); check(true); }
            }
            // Who it is about can be shortened when it is somebody with a very long name. What there is to beat cannot.
            for (const lead of goals) {
              scene.tell("Paused", { lead });
              const said = scene.lines().filter((l) => l.lead).map((l) => l.text).join(" ");
              const [, score] = lead[1].split("\n");
              if (score ? !said.endsWith(score) : !said.startsWith("Rob ")) poor.push(`${theme} ${w}: ${said}`);
            }
            // The seconds at their largest, beside a big score to beat.
            for (const beat of [0, 412, 99_998]) {
              inBar.length = 0;
              Object.assign(scene, { beat, shown: 98_765, news: null });
              scene.drawTop({ ...round, phase: "play", time: 8.95, taken: beat ? beat - 1 : 98_765 }, 0);
              inBar.sort((a, b) => a.from - b.from).forEach((b, i, all) => { if (i && b.from < all[i - 1].to + 2) poor.push(`${theme} ${w}: ${all[i - 1].text} runs into ${b.text}`); });
              if (inBar.at(-1).to > scene.W - 40 / scene.css) poor.push(`${theme} ${w}: ${inBar.at(-1).text} runs into the way out`);
            }
          }
        }
        return poor;
      });
      assert.deepEqual(tight, []);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`the ship and the dog are never cut off in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "", { viewport: { width: 800, height: 600 } });
    try {
      const poor = await page.evaluate(async () => {
        const [{ Scene, HUD, FIELD, jumpOf }, game, { buildModel, sampleProfile }, { resolveTheme }] = await Promise.all(
          ["/scene.js", "/src/game.js", "/src/index.js", "/src/themes.js"].map((file) => import(file)));
        const model = buildModel(sampleProfile());
        const field = game.plant(model);
        const scene = new Scene(document.createElement("canvas"), { theme: resolveTheme("pasture", "dark"), animal: "cow", model, field });
        const poor = [];
        for (const [w, h, ratio] of [[390, 844, 3], [320, 480, 2], [844, 390, 3], [844, 390, 1], [667, 331, 2], [568, 320, 2], [768, 1024, 2], [768, 800, 1], [1280, 800, 1], [1366, 625, 1], [1440, 900, 1], [1920, 1080, 1]]) {
          scene.resize(w, h, ratio);
          if (scene.css < 1) poor.push(`${w}x${h}: drawn at ${scene.css}`);
          // The ship is 84 units wide and its dome ends 34 above the hatch. Two lines in the bar take 34.
          if (scene.hatch - 34 < HUD + 34) poor.push(`${w}x${h}: the bar covers the dome`);
          // However low the sky is, what the rules call taken is at the hatch, and what stands on the ground is on it.
          for (const row of [0, 6]) if (Math.abs(row * 16 - 2 + scene.rise - game.climb(row) * scene.lift(row)) > 0.01) poor.push(`${w}x${h}: taken away from the hatch`);
          if (Math.abs(scene.H - scene.below - 24 - FIELD - scene.ground) > 2 || (!scene.map && scene.below)) poor.push(`${w}x${h}: a hole under the months`);
          for (const x of [0, field.width]) {
            const round = game.newRound(field);
            round.ship.x = x;
            for (let i = 0; i < 200; i++) scene.follow(round, 0.05);
            // Where the view moves, it goes far enough for all of the ship.
            if (!scene.whole && (x - 42 < scene.cam || x + 42 > scene.cam + scene.W)) poor.push(`${w}x${h}: half a ship at ${x}`);
          }
        }
        // A dog that bites is seen to leap, and to come down again.
        const arc = [0, 0.1, 0.4].map((t) => jumpOf({ mood: "proud", t }));
        if (!(arc[0] > 0 && arc[1] > arc[0] && arc[1] < 1 && arc[2] === 1)) poor.push(`the bite: ${arc}`);
        return poor;
      });
      assert.deepEqual(poor, []);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`every theme draws the game in colours it has in ${engine}`, async () => {
    const { context, page, problems } = await visit(engine, "", { viewport: { width: 800, height: 600 } });
    try {
      const plain = await page.evaluate(async () => {
        const [{ Scene }, { Observatory }, game, { buildModel, sampleProfile, THEMES }, { resolveTheme }, { ANIMALS }] = await Promise.all(
          ["/scene.js", "/observatory.js", "/src/game.js", "/src/index.js", "/src/themes.js", "/src/sprites.js"].map((file) => import(file)));
        const model = buildModel(sampleProfile());
        const field = game.plant(model);
        const poor = [];
        const themes = Object.keys(THEMES);
        const canvas = document.createElement("canvas");
        const colours = () => new Set(new Uint32Array(canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.buffer)).size;
        for (const [i, name] of themes.entries()) for (const mode of ["dark", "light"]) for (const calm of [false, true]) {
          const animal = Object.keys(ANIMALS)[(i + (mode === "dark" ? 0 : 1)) % 4];
          const scene = new (name === "observatory" ? Observatory : Scene)(canvas, { theme: resolveTheme(name, mode), animal, model, field, calm });
          scene.hint = true;
          const round = game.newRound(field);
          for (const [w, h] of [[1000, 640], [390, 844], [844, 390]]) {
            scene.resize(w, h);
            scene.update(round, 0.1);
            scene.draw(round, 1);
            const one = canvas.toDataURL();
            scene.draw(round, 2.4);
            // Before the first beam nothing has to move, so for somebody who asked for that nothing does.
            if ((canvas.toDataURL() === one) !== calm) poor.push(`${name} ${mode} ${w}: ${calm ? "moves" : "does not move"}`);
            if (colours() < 12) poor.push(`${name} ${mode} ${w}: ${colours()} colours`);
          }
          // Something in the beam, the dog in the air, the end, the way back and the photograph.
          for (let n = 0; n < 120 * 62; n++) {
            const steer = Math.floor(n / 300) % 2 ? 1 : 0;
            game.step(round, { steer, beam: !steer });
            scene.hear(round);
            if (n % 60 === 0) { scene.update(round, 0.5); scene.draw(round, n / 120); }
          }
          scene.photograph(round);
          if (colours() < 12) poor.push(`${name} ${mode}: the photograph has ${colours()} colours`);
        }
        return poor;
      });
      assert.deepEqual(plain, []);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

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
        await page.keyboard.press("Shift");
        assert.deepEqual(await page.evaluate(() => ["#login", "#who"].map((s) => getComputedStyle(document.querySelector(s)).outlineStyle)), ["none", "solid"], "one ring, round the whole box");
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
