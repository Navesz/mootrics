import assert from "node:assert/strict";
import { test } from "node:test";
import { PANELS, THEME_NAMES, THEMES, renderAll, sampleProfile } from "../src/index.js";
import { ANIMALS } from "../src/sprites.js";
import { contrast } from "../src/util.js";

const empty = { login: "new-here", name: null, days: [], repos: [], stats: {} };
const quiet = { ...sampleProfile(), login: "quiet" };
quiet.days = quiet.days.map((d) => ({ ...d, count: 0 }));
quiet.repos = [];

/** Small on purpose: tags must nest, attributes must be quoted, nothing may leak from a missing value. */
function assertHealthy(svg, where) {
  assert.doesNotMatch(svg, /undefined|NaN|Infinity|\[object/, `${where}: a missing value leaked into the image`);
  assert.doesNotMatch(svg, /<script|<foreignObject|\son\w+=|javascript:/i, `${where}: GitHub would strip this`);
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

for (const theme of THEME_NAMES) {
  test(`${theme}: every panel, animal, mode and size is well formed`, () => {
    for (const animal of Object.keys(ANIMALS)) {
      const files = renderAll(sampleProfile(), { panels: "all", theme, animal });
      assert.equal(Object.keys(files).length, PANELS.length * 4);
      for (const [name, svg] of Object.entries(files)) assertHealthy(svg, `${theme}/${animal}/${name}`);
    }
  });

  test(`${theme}: small text stays readable`, () => {
    for (const mode of ["dark", "light"]) {
      const c = THEMES[theme][mode];
      for (const key of ["text", "muted", "accent", "accent2"]) {
        const ratio = contrast(c[key], c.ui);
        assert.ok(ratio >= 4.5, `${mode} ${key} on ui is ${ratio.toFixed(2)}, needs 4.5`);
      }
    }
  });
}

test("accounts with nothing in them still get a picture", () => {
  for (const profile of [empty, quiet, { ...sampleProfile(), days: sampleProfile().days.slice(-3) }]) {
    for (const [name, svg] of Object.entries(renderAll(profile, { panels: "all" }))) assertHealthy(svg, `${profile.login}/${name}`);
  }
});

test("hostile or unusual names cannot break the image", () => {
  const profile = sampleProfile({ login: "a".repeat(39) });
  profile.name = `"><script>alert(1)</script> \u0007 \u{1F404} 名前`;
  profile.repos[0].name = "x".repeat(100);
  profile.repos[0].languages = [{ name: "<b>&\"'", color: null, size: 10 }];
  for (const [name, svg] of Object.entries(renderAll(profile, { panels: "all", headline: "<img src=x onerror=alert(1)> & co ".repeat(9) }))) {
    assertHealthy(svg.replace(/&lt;img src=x onerror=alert\(1\)&gt;/g, ""), name);
  }
});

test("the same data always draws the same image", () => {
  const now = Date.UTC(2026, 11, 20);
  assert.deepEqual(renderAll(sampleProfile(), { panels: "all" }, { now }), renderAll(sampleProfile(), { panels: "all" }, { now }));
});

test("images stay light enough for a README", () => {
  for (const [name, svg] of Object.entries(renderAll(sampleProfile(), { panels: "all", herd: "10" }))) {
    assert.ok(svg.length < 160_000, `${name} is ${(svg.length / 1024).toFixed(0)} KB`);
  }
});

test("reduced motion turns every animation off", () => {
  for (const svg of Object.values(renderAll(sampleProfile(), { panels: "all" }))) {
    assert.match(svg, /@media \(prefers-reduced-motion:reduce\)\{\*\{animation:none!important\}\}/);
  }
});
