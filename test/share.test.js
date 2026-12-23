import assert from "node:assert/strict";
import { test } from "node:test";
import { THEME_NAMES, renderAll, sampleProfile } from "../src/index.js";
import { ADDRESS, CARD_SCALE, card, still } from "../src/share.js";
import { resolveTheme } from "../src/themes.js";

const look = (theme = "pasture", mode = "dark") => resolveTheme(theme, mode);
const words = { title: "octofarmer", line: "853 contributions in a year", call: "See your own field at" };

test("a saved picture is wide enough for a post and keeps every image inside its frame", () => {
  for (const sizes of [[[880, 304]], [[880, 304], [880, 268], [880, 120], [880, 240]]]) {
    const { width, height, slots, svg } = card({ theme: look(), ...words, sizes });
    assert.ok(width * CARD_SCALE >= 1200);
    assert.ok(height >= width / 1.91, "social sites would crop it");
    assert.equal(slots.length, sizes.length);
    slots.forEach((s, i) => {
      assert.ok(Math.abs(s.w / s.h - sizes[i][0] / sizes[i][1]) < 0.01, "stretched");
      assert.ok(s.x >= 0 && s.x + s.w <= width && s.y >= (i ? slots[i - 1].y + slots[i - 1].h : 130), "covers its neighbour");
    });
    assert.ok(slots.at(-1).y + slots.at(-1).h <= height - 60, "no room for the address");
    assert.match(svg, new RegExp(`width="${width}" height="${height}"`));
  }
  // The pasture's own squares have to land on whole pixels of the file.
  assert.equal((card({ theme: look(), ...words, sizes: [[880, 304]] }).slots[0].w / 880) * 2 * CARD_SCALE, 5);
});

test("the frame says whose field it is and where it came from", () => {
  const quiet = card({ theme: look("observatory"), ...words, title: "a<b", sizes: [[880, 300]] }).svg;
  assert.ok(quiet.includes(">a&lt;b</text>") && quiet.includes(`>See your own field at ${ADDRESS}</text>`));
  const drawn = (more) => card({ theme: look(), ...words, ...more, sizes: [[880, 300]] }).svg;
  assert.notEqual(drawn(), drawn({ title: "octofarmers" }));
  assert.notEqual(drawn(), drawn({ line: "854 contributions in a year" }));
  for (const theme of THEME_NAMES) for (const mode of ["dark", "light"]) {
    for (const title of ["a", "a-very-long-login-of-39-characters-okay"]) {
      const { svg } = card({ theme: look(theme, mode), ...words, title, sizes: [[880, 304]] });
      assert.doesNotMatch(svg, /undefined|NaN| d=""|\u2026/, `${theme} ${mode} ${title}`);
      for (const [, x] of svg.matchAll(/M(-?[\d.]+) /g)) assert.ok(x >= 0 && x < 1200, `${theme}: words run off the edge`);
    }
  }
});

test("a picture for keeping holds still", () => {
  for (const theme of ["pasture", "observatory"]) {
    for (const [name, svg] of Object.entries(renderAll(sampleProfile(), { theme, panels: "all" }))) {
      assert.match(still(svg), /[^{]\*\{animation:none!important\}/, name);
      assert.doesNotMatch(still(svg), /prefers-reduced-motion/, name);
    }
  }
});
