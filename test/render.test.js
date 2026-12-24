import assert from "node:assert/strict";
import { test } from "node:test";
import { THEME_NAMES, THEMES, panelsOf, renderAll, sampleProfile } from "../src/index.js";
import { ANIMALS } from "../src/sprites.js";
import { contrast } from "../src/util.js";

const empty = { login: "new-here", name: null, days: [], repos: [], stats: {} };
const quiet = { ...sampleProfile(), login: "quiet" };
quiet.days = quiet.days.map((d) => ({ ...d, count: 0 }));
quiet.repos = [];

/** Small on purpose: tags must nest, attributes must be quoted, nothing may leak from a missing value. */
function assertHealthy(svg, where) {
  assert.doesNotMatch(svg, /undefined|NaN|Infinity|\[object/, `${where}: a missing value leaked into the image`);
  // Escaped words are harmless, so only the tags are searched. A stray < is caught further down.
  const tags = svg.replace(/>[^<]*</g, "><");
  assert.doesNotMatch(tags, /<script|<foreignObject|\son\w+=|javascript:/i, `${where}: GitHub would strip this`);
  const links = svg.replace('xmlns="http://www.w3.org/2000/svg"', "").match(/(?:href|src)="(?!#)|url\((?!#)|https?:/g);
  assert.equal(links, null, `${where}: images cannot load anything from outside`);
  const stack = [];
  for (const [, close, tag, , self] of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g)) {
    if (close) assert.equal(stack.pop(), tag, `${where}: </${tag}> closes the wrong element`);
    else if (!self) stack.push(tag);
  }
  assert.deepEqual(stack, [], `${where}: unclosed elements`);
  assert.equal((svg.match(/</g) ?? []).length, (svg.match(/<\/?[a-zA-Z]+(?:\s+[\w:-]+="[^"<]*")*\s*\/?>/g) ?? []).length, `${where}: a stray <`);
}

/** One theme per renderer: what depends on the drawing code rather than on the colours is checked on both. */
const LOOKS = ["pasture", "observatory"];
const everyLook = (profile, options = {}, extra) => LOOKS.flatMap((theme) =>
  Object.entries(renderAll(profile, { theme, panels: "all", ...options }, extra)).map(([name, svg]) => [`${theme}/${name}`, svg]));

for (const theme of THEME_NAMES) {
  test(`${theme}: every panel, animal, mode and size is well formed`, () => {
    for (const animal of Object.keys(ANIMALS)) {
      const files = renderAll(sampleProfile(), { panels: "all", theme, animal });
      assert.equal(Object.keys(files).length, panelsOf(theme).length * 4);
      for (const [name, svg] of Object.entries(files)) assertHealthy(svg, `${theme}/${animal}/${name}`);
    }
  });

  test(`${theme}: small text stays readable`, () => {
    for (const mode of ["dark", "light"]) {
      const c = THEMES[theme][mode];
      for (const key of ["text", "muted", "faint", "accent", "accent2", "accent3"].filter((k) => k in c)) {
        const ratio = contrast(c[key], c.ui);
        assert.ok(ratio >= 4.5, `${mode} ${key} on ui is ${ratio.toFixed(2)}, needs 4.5`);
      }
    }
  });
}

test("accounts with nothing in them still get a picture", () => {
  for (const profile of [empty, quiet, { ...sampleProfile(), days: sampleProfile().days.slice(-3) }]) {
    for (const [name, svg] of everyLook(profile)) assertHealthy(svg, `${profile.login}/${name}`);
  }
});

test("hostile or unusual names cannot break the image", () => {
  const profile = sampleProfile({ login: "a".repeat(39) });
  profile.name = `"><script>alert(1)</script> \u0007 \u{1F404} 名前`;
  profile.repos[0].name = "x".repeat(100);
  profile.repos[0].languages = [{ name: "<b>&\"'", color: null, size: 10 }];
  for (const [name, svg] of everyLook(profile, { headline: "<img src=x onerror=alert(1)> & co ".repeat(9) })) {
    assertHealthy(svg, name);
  }
});

const NAMES = ["Łukasz Ørsted", "Владимир", "山田太郎", "محمد عبد الله", "დავით", "अमिताभ बच्चन", "\u{1F404}", "Владимир Smith"];

test("a name is drawn whole or in another font, never with letters missing", () => {
  const draw = (name) => everyLook({ ...sampleProfile(), name }, { title: name });
  for (const name of NAMES) {
    for (const [file, svg] of draw(name)) {
      assertHealthy(svg, `${name}/${file}`);
      assert.doesNotMatch(svg, / d=""/, `${name}/${file}: something was left undrawn`);
    }
  }
  const pasture = (name) => Object.fromEntries(draw(name).filter(([file]) => /^pasture\/(stars|abduction)/.test(file)));
  for (const [name, whole] of [["Владимир Smith", "ВЛАДИМИР SMITH"], ["€uro Dev", "€URO DEV"]]) {
    for (const [file, svg] of Object.entries(pasture(name))) assert.ok(svg.includes(`>${whole}</text>`), `${name}/${file}`);
  }
  // Everything but the accessible label, which keeps the name as it is written.
  const art = (svg) => svg.slice(svg.indexOf("<defs>"));
  const [stroked, plain] = [pasture("Łukasz Ørsted"), pasture("Lukasz Orsted")];
  for (const file of Object.keys(plain)) assert.equal(art(stroked[file]), art(plain[file]), file);
});

test("a title or a name with nothing to draw falls back to the login", () => {
  // The last three are what people put in a profile to show no name at all: two Hangul fillers and a blank Braille cell.
  for (const blank of ["\u200b\u0007", "\u3164", "\u115f\u1160", "\u2800 \u2800"]) {
    const profile = { ...sampleProfile(), name: blank };
    const known = { ...sampleProfile(), name: null };
    assert.deepEqual(everyLook(profile, { title: blank }), everyLook(known), JSON.stringify(blank));
  }
  const padded = everyLook({ ...sampleProfile(), name: "\u3164Ana\u3164" });
  assert.deepEqual(padded, everyLook({ ...sampleProfile(), name: "Ana" }), "a blank beside a name is no part of it");
});

test("a shortened name keeps its ellipsis at the end, whichever way it is read", () => {
  const name = "عبد الرحمن ".repeat(9).trim();
  for (const [file, svg] of everyLook({ ...sampleProfile(), name }, { title: name })) {
    const cut = svg.match(/<text [^>]*>[^<]*\u2026<\/text>/g) ?? [];
    if (/stars|abduction/.test(file)) assert.equal(cut.length, 1, file);
    for (const text of cut) assert.match(text, / direction="rtl" text-anchor="end"/, file);
  }
});

test("the observatory shows your own line instead of the languages when you write one", () => {
  const hero = (subline) => renderAll(sampleProfile(), { theme: "observatory", subline })["stars-dark.svg"];
  assert.ok(hero("a bias for shipping & cows").includes(">a bias for shipping &amp; cows<"));
  assert.ok(hero("").includes(">TypeScript \u00b7 "));
  assertHealthy(hero("w".repeat(300)), "a very long line");
});

test("the same data always draws the same image", () => {
  const now = Date.UTC(2026, 11, 20);
  assert.deepEqual(everyLook(sampleProfile(), {}, { now }), everyLook(sampleProfile(), {}, { now }));
});

test("images stay light enough for a README", () => {
  for (const [name, svg] of everyLook(sampleProfile(), { herd: "10" })) {
    assert.ok(svg.length < 160_000, `${name} is ${(svg.length / 1024).toFixed(0)} KB`);
  }
});

test("reduced motion turns every animation off", () => {
  for (const [name, svg] of everyLook(sampleProfile())) {
    assert.match(svg, /@media \(prefers-reduced-motion:reduce\)\{\*\{animation:none!important\}\}/, name);
    // That rule only reaches CSS. An <animate> would keep moving, and a script-free image cannot stop it.
    assert.doesNotMatch(svg, /<animate|<set\b/, name);
  }
});
