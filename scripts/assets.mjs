// Redraws every picture used by the README and the social card. Run after changing the art.
import { mkdirSync, writeFileSync } from "node:fs";
import { renderAll, sampleProfile } from "../src/index.js";
import { pixelText, rect, textWidth } from "../src/pixel.js";
import { THEMES } from "../src/themes.js";

const now = Date.UTC(2026, 11, 20);
const draw = (options) => renderAll(sampleProfile(), options, { now });
mkdirSync("docs/img", { recursive: true });
for (const [name, svg] of Object.entries(draw({ panels: "all" }))) writeFileSync(`docs/img/${name}`, svg);
// The close-up is the one that reads at half the width of a README. The scoreboard carries the caption.
for (const [theme, animal, herd] of [["mars", "sheep", "sheep"], ["arcade", "pig", "pigs"], ["winter", "capybara", "capybaras"], ["pocket", "cow", "cows"]]) {
  const files = draw({ theme, animal, title: `${theme} with ${herd}` });
  for (const mode of ["dark", "light"]) writeFileSync(`docs/img/theme-${theme}-phone-${mode}.svg`, files[`abduction-phone-${mode}.svg`]);
}
for (const [name, svg] of Object.entries(draw({ theme: "observatory", panels: "all" }))) writeFileSync(`docs/img/observatory-${name}`, svg);

const t = THEMES.pasture.dark;
const scene = draw({})["abduction-dark.svg"].replace('width="880" height="304"', 'x="40" y="204" width="1200" height="414.5"');
const px = 14;
const w = textWidth("MOOTRICS", px);
const line = "YOUR CONTRIBUTION GRAPH IS A PASTURE. SOMETHING IS STEALING THE COWS.";
writeFileSync("docs/img/social.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640" shape-rendering="crispEdges">
<path fill="${t.ui}" d="${rect(0, 0, 1280, 640)}"/>${pixelText("MOOTRICS", 640 - w / 2, 48, { px, fill: t.accent })}${pixelText(line, 640 - textWidth(line, 3) / 2, 152, { px: 3, fill: t.muted })}
${scene}</svg>\n`);
console.log("docs/img redrawn");
