import { buildModel } from "./model.js";
import { parseOptions } from "./options.js";
import { renderAbduction } from "./panels/abduction.js";
import { renderHerd } from "./panels/herd.js";
import { OBSERVATORY } from "./panels/observatory.js";
import { renderRhythm } from "./panels/rhythm.js";
import { renderStars } from "./panels/stars.js";
import { resolveTheme } from "./themes.js";

export { buildModel } from "./model.js";
export { OPTIONS, PANELS, panelsOf, parseOptions } from "./options.js";
export { sampleProfile } from "./sample.js";
export { THEMES, THEME_NAMES } from "./themes.js";

const PASTURE = { abduction: renderAbduction, rhythm: renderRhythm, herd: renderHerd, stars: renderStars };
const RENDERERS = { observatory: OBSERVATORY };
export const VARIANTS = [
  { mode: "dark", layout: "wide", suffix: "-dark" },
  { mode: "light", layout: "wide", suffix: "-light" },
  { mode: "dark", layout: "phone", suffix: "-phone-dark" },
  { mode: "light", layout: "phone", suffix: "-phone-light" },
];

/** One image as an SVG string. Pure: no network, no disk, works in a browser. */
export function renderPanel(name, model, options, { mode = "dark", layout = "wide" } = {}) {
  const render = (RENDERERS[options.theme] ?? PASTURE)[name];
  if (!render) throw new Error(`The ${options.theme} theme has no panel "${name}".`);
  return render({ theme: resolveTheme(options.theme, mode, options.colors), model, options, layout });
}

/** Every file a README needs: { "abduction-dark.svg": "<svg…", … }. */
export function renderAll(raw, rawOptions = {}, { now } = {}) {
  const options = parseOptions(rawOptions);
  const model = buildModel(raw, { now, exclude: options.exclude, shading: options.shading });
  const files = {};
  for (const name of options.panels) {
    for (const v of VARIANTS) files[`${name}${v.suffix}.svg`] = renderPanel(name, model, options, v);
  }
  return files;
}

const ALT = {
  abduction: (u) => `${u}'s contribution graph as a pasture, visited by a UFO`,
  rhythm: (u) => `${u}'s weekly contributions`,
  herd: (u) => `${u}'s most used languages`,
  stars: (u) => `${u}'s repositories as a constellation`,
};

/** The block to paste in a README. Phones and light mode each get their own file. */
export function snippet(login, panels, { branch = "mootrics", repo = login } = {}) {
  const base = `https://raw.githubusercontent.com/${login}/${repo}/${branch}`;
  return panels.map((p) => `<a href="https://github.com/Navesz/mootrics">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="${base}/${p}-phone-light.svg">
    <source media="(max-width: 600px)" srcset="${base}/${p}-phone-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="${base}/${p}-light.svg">
    <img src="${base}/${p}-dark.svg" width="100%" alt="${ALT[p](login)}">
  </picture>
</a>`).join("\n\n");
}
