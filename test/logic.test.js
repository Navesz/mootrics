import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { OPTIONS, PANELS, buildModel, parseOptions, sampleProfile, snippet } from "../src/index.js";
import { streaks } from "../src/model.js";
import { pickDays } from "../src/panels/abduction.js";
import { splitHerd } from "../src/panels/herd.js";
import { _font, fitText, spells, textWidth, toPixelText } from "../src/pixel.js";
import { THEMES, colorNames, resolveTheme } from "../src/themes.js";
import { capitals, emWidth, wrap } from "../src/util.js";
import { Timeline } from "../src/timeline.js";

test("action.yml offers exactly the options the code reads", () => {
  const yml = readFileSync(new URL("../action.yml", import.meta.url), "utf8");
  const inputs = [...yml.slice(yml.indexOf("inputs:"), yml.indexOf("\nruns:")).matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]);
  assert.deepEqual(inputs, [...Object.keys(OPTIONS), "branch", "token", "default-branch"]);
  for (const [key, spec] of Object.entries(OPTIONS)) {
    // An input's default always reaches the code, so it has to be one the code would pick itself.
    const value = Array.isArray(spec.default) || typeof spec.default === "object" ? "" : String(spec.default);
    assert.ok(yml.includes(`  ${key}:\n    description: ${JSON.stringify(spec.about)}\n    required: false\n    default: ${JSON.stringify(value)}\n`), `${key}: differs`);
  }
});

test("the package depends on nothing", () => {
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(manifest).filter((key) => /dependencies/i.test(key)), []);
});

test("options say what is wrong", () => {
  assert.throws(() => parseOptions({ theme: "moon" }), /"moon" is not one of pasture/);
  assert.throws(() => parseOptions({ herd: "99" }), /from 1 to 10/);
  assert.throws(() => parseOptions({ panels: "abduction, hero" }), /"hero" is not one of/);
  assert.throws(() => parseOptions({ colors: "beam=red" }), /needs a hex colour/);
  assert.throws(() => parseOptions({ themes: "mars" }), /Unknown option "themes"/);
  assert.deepEqual(parseOptions({ colors: "beam=#f0a, barn=#224488" }).colors, { beam: "#f0a", barn: "#224488" });
  assert.deepEqual(parseOptions({ panels: "all" }).panels, PANELS);
});

test("colours can be separated the way people type them", () => {
  const both = { beam: "#ff00aa", barn: "#224488" };
  for (const typed of ["beam=#ff00aa, barn=#224488", "beam=#ff00aa barn=#224488", "beam: #ff00aa  barn: #224488", "beam = #ff00aa\nbarn = #224488\n", "beam=#ff00aa; barn=#224488;"]) {
    assert.deepEqual(parseOptions({ colors: typed }).colors, both, typed);
  }
  assert.throws(() => parseOptions({ colors: "beam=#ff00aa barn=blue" }), /"barn" needs a hex colour like #ff00aa, not "blue"/);
  assert.throws(() => parseOptions({ colors: "beam" }), /"beam" needs a hex colour like #ff00aa\./);
});

test("a theme only offers what it can draw", () => {
  assert.deepEqual(parseOptions({}).panels, ["abduction"]);
  assert.deepEqual(parseOptions({ theme: "observatory" }).panels, ["stars"]);
  assert.deepEqual(parseOptions({ theme: "observatory", panels: "all" }).panels, ["stars", "rhythm", "herd"]);
  assert.throws(() => parseOptions({ theme: "observatory", panels: "abduction" }), /observatory theme has no "abduction". It draws stars, rhythm, herd/);
});

test("every theme has every colour, and the README lists the ones you can change", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const listed = (after) => [...readme.slice(readme.indexOf(after)).split("\n\n")[1].matchAll(/`(\w+)`/g)].map((m) => m[1]);
  assert.deepEqual(listed("take one hex colour each"), colorNames("pasture"));
  assert.deepEqual(listed("The observatory has its own"), colorNames("observatory"));
  for (const [name, theme] of Object.entries(THEMES)) for (const mode of ["dark", "light"]) {
    // A theme that brings its own panels brings its own colours; the rest share the pasture's.
    assert.deepEqual(Object.keys(theme[mode]).sort(), Object.keys(THEMES[theme.panels ? name : "pasture"].dark).sort(), `${name} ${mode}`);
    if (!theme.panels) assert.equal(theme[mode].grass.length, 5);
  }
  assert.throws(() => resolveTheme("observatory", "dark", { barn: "#ffffff" }), /Unknown colour "barn". The observatory theme has: star/);
  assert.equal(resolveTheme("mars", "dark", { beam: "#f0a" }).beam, "#f0a");
  assert.throws(() => resolveTheme("mars", "dark", { grass: "#ffffff" }), /Unknown colour "grass"/);
});

test("the herd always adds up to twenty", () => {
  for (const shares of [[1], [0.5, 0.5], [0.34, 0.33, 0.33], [0.97, 0.01, 0.01, 0.01], [0.53, 0.39, 0.04, 0.03, 0.01]]) {
    assert.equal(splitHerd(shares.map((share) => ({ share }))).reduce((a, b) => a + b, 0), 20);
  }
  assert.deepEqual(splitHerd([]), []);
});

test("animals stand on the busiest days, in date order, never on top of each other", () => {
  const cells = [5, 9, 0, 8, 1, 7, 7, 2, 30].map((count, col) => ({ count, col, date: `2026-01-0${col + 1}` }));
  const days = pickDays(cells, 3);
  assert.deepEqual(days.map((d) => d.count), [9, 7, 30]);
  assert.ok(days.every((d, i) => i === 0 || d.col - days[i - 1].col >= 3));
});

test("a quiet today does not end a streak", () => {
  const d = (s) => [...s].map((c) => ({ count: Number(c) }));
  assert.deepEqual(streaks(d("0111011")), { current: 2, longest: 3 });
  assert.deepEqual(streaks(d("01110")), { current: 3, longest: 3 });
  assert.deepEqual(streaks(d("011100")), { current: 0, longest: 3 });
  assert.deepEqual(streaks([]), { current: 0, longest: 0 });
});

test("even shading spreads a year that one huge day would flatten", () => {
  const profile = sampleProfile();
  profile.days[10].count = 5000;
  profile.days = profile.days.map((d) => ({ ...d, level: d.count === 0 ? 0 : d.count === 5000 ? 4 : 1 }));
  const levels = (shading) => new Set(buildModel(profile, { shading }).days.map((d) => d.level)).size;
  assert.equal(levels("github"), 3);
  assert.equal(levels("even"), 5);
});

test("weeks start on Sunday and lose no day", () => {
  const model = buildModel(sampleProfile());
  assert.equal(model.weeks.flatMap((w) => w.days).filter(Boolean).length, model.days.length);
  for (const w of model.weeks) w.days.forEach((d, i) => d && assert.equal(new Date(`${d.date}T00:00:00Z`).getUTCDay(), i));
});

test("pixel text folds accents, drops the undrawable and fits its slot", () => {
  assert.equal(toPixelText("João Ñandú"), "JOAO NANDU");
  assert.equal(toPixelText("牛 cow 🐄"), "COW");
  assert.ok(textWidth(fitText("w".repeat(39), 200)) <= 200);
  assert.equal(fitText("whatthefuck.is-this", 130), "WHATTHEFUC\u2026");
});

test("the pixel font keeps every letter it can spell, and knows when it cannot", () => {
  const same = {
    "Łukasz Ørsted": "LUKASZ ORSTED", "Æther Đorđe": "AETHER DORDE", "Þóra Œuvre": "THORA OEUVRE", "Straße": "STRASSE",
    "Ngô Đình Việt": "NGO DINH VIET", "Işık İnce": "ISIK INCE", "Seán O\u2019Brien \u2013 dev": "SEAN O'BRIEN - DEV", "\u{1d543}\u{1d556}\u{1d560}": "LEO",
    "½ Dev": "1/2 DEV", "Acme™": "ACME", "Ada × Bob": "ADA X BOB",
  };
  for (const [name, drawn] of Object.entries(same)) {
    assert.equal(toPixelText(name), drawn);
    assert.ok(spells(name), name);
  }
  for (const name of ["Владимир Smith", "山田 Taro", "محمد", "Γιώργος", "김민준", "\u{1F404}", " ", ""]) assert.ok(!spells(name), name);
  for (const name of ["€uro Dev", "₿itcoin Dan", "M₿", "∆nna", "C♯ Dev"]) assert.ok(!spells(name), `${name}: a sign that stands for a letter`);
  for (const name of ["Zoë \u{1F404}", "☆ Ana ☆", "Ana \u2192 Bob", "Ana♥"]) assert.ok(spells(name), `${name}: losing an ornament does not spoil a name`);
});

test("the pixel font has every character on a keyboard, five rows each", () => {
  for (let code = 33; code < 127; code++) assert.equal(toPixelText(String.fromCharCode(code)).length, 1, String.fromCharCode(code));
  for (const [ch, bits] of Object.entries(_font.GLYPHS)) assert.match(bits, /^[#.]{25}$/, ch);
  for (const [ch, [w, bits]] of Object.entries(_font.NARROW)) assert.ok(bits.length === w * 5 && /^[#.]+$/.test(bits), ch);
});

test("capitals leave alone the scripts that have none to show", () => {
  assert.equal(capitals("Владимир straße"), "ВЛАДИМИР STRASSE");
  assert.equal(capitals("გიორგი"), "გიორგი");
  assert.equal(capitals("Γιώργος"), "ΓΙΩΡΓΟΣ");
});

test("long text wraps to two lines that fit, with or without spaces", () => {
  for (const text of ["one two three four five six seven eight nine ten eleven twelve", "x".repeat(200), "\u79c1\u306f\u30a6\u30a7\u30d6\u88fd\u54c1".repeat(9), ""]) {
    const lines = wrap(text, 12);
    assert.ok(lines.length <= 2 && lines.every((l) => emWidth(l) <= 12), text);
  }
  assert.deepEqual(wrap("short", 12), ["short"]);
  assert.equal(wrap("\u79c1".repeat(40), 12).length, 2);
});

test("the first frame is the poster, not a blank start", () => {
  const tl = new Timeline({ duration: 10, poster: 5 });
  tl.track([[0, { x: 0, o: 0 }], [4, { x: 0, o: 1 }], [6, { x: 100, o: 1 }], [10, { x: 100, o: 0 }]]);
  assert.match(tl.css(), /\.k0\{transform:translate\(50px,0px\);opacity:1;animation:k0 10s linear -5s infinite\}/);
});

test("the README block covers phones and light mode", () => {
  const html = snippet("octocat", ["abduction"]);
  for (const f of ["-phone-light", "-phone-dark", "-light", "-dark"]) assert.ok(html.includes(`octocat/octocat/mootrics/abduction${f}.svg`));
  assert.match(html, /alt="octocat's contribution graph/);
});
