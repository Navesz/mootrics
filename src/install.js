import { OPTIONS, panelsOf } from "./options.js";
import { esc } from "./util.js";

/** Everything that takes somebody from a preview to a picture on their profile: links, workflow, README block. */
export const SITE = "https://navesz.github.io/mootrics/";
const WORKFLOW_PATH = ".github/workflows/mootrics.yml";

/** The settings a theme answers to, apart from the words. The observatory has no animals to count. */
const settingsOf = (theme = OPTIONS.theme.default) => (panelsOf(theme).includes("abduction") ? ["theme", "animal", "herd", "speed"] : ["theme", "speed"]);
const changed = (look) => settingsOf(look.theme).filter((key) => look[key] !== undefined && look[key] !== OPTIONS[key].default);

/** The address of the playground with somebody's field in it. Only what differs from the defaults is spelled out. */
export function fieldUrl(login, look = {}, base = SITE) {
  const q = new URLSearchParams();
  if (login) q.set("u", login);
  for (const key of changed(look)) q.set(key, look[key]);
  if (look.panels && look.panels.join() !== panelsOf(look.theme)[0]) q.set("panels", look.panels.join(","));
  return q.size ? `${base}?${q}` : base;
}

/** Spreads everyone's daily run over the hour instead of hitting GitHub all at once. */
const minute = (login) => [...(login || "cow")].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 60, 7);

/** The workflow file, with only the settings that differ from the defaults. */
export function workflow(login, look) {
  const offered = panelsOf(look.theme);
  const lines = [];
  if (look.panels.join() !== offered[0]) lines.push(`panels: ${look.panels.length === offered.length ? "all" : look.panels.join(", ")}`);
  for (const key of changed(look)) lines.push(`${key}: ${look[key]}`);
  // A JSON string is a YAML string too, so a colon or a quote in somebody's name cannot break the file.
  for (const key of ["title", "headline", "subline"]) if (look[key]?.trim()) lines.push(`${key}: ${JSON.stringify(look[key].trim())}`);
  const inputs = lines.length ? `\n        with:\n${lines.map((l) => `          ${l}`).join("\n")}` : "";
  return `name: mootrics
on:
  schedule:
    - cron: "${minute(login)} 5 * * *"
  workflow_dispatch:
  push:
    paths: [${WORKFLOW_PATH}]
permissions:
  contents: write
jobs:
  draw:
    runs-on: ubuntu-latest
    steps:
      - uses: Navesz/mootrics@v1${inputs}
`;
}

/** GitHub's "new file" page with the workflow typed in. It answers 404 unless the branch is one the repository has. */
export const newFileUrl = (login, home, text) =>
  `https://github.com/${login}/${home.name}/new/${home.branch.split("/").map(encodeURIComponent).join("/")}` +
  `?filename=${encodeURIComponent(WORKFLOW_PATH)}&value=${encodeURIComponent(text)}`;

const ALT = {
  abduction: (u) => `${u}'s contribution graph as a pasture, visited by a UFO`,
  rhythm: (u) => `${u}'s weekly contributions`,
  herd: (u) => `${u}'s most used languages`,
  stars: (u) => `${u}'s repositories as a constellation`,
};

/**
 * The block to paste in a README. Phones and light mode each get their own file, and the picture
 * opens the playground on the same field. `user` is who was drawn, when that is not the repository owner.
 */
export function snippet(login, panels, { branch = "mootrics", repo = login, user = login, look = {} } = {}) {
  const base = `https://raw.githubusercontent.com/${login}/${repo}/${branch}`;
  const href = esc(fieldUrl(user, { theme: look.theme, animal: look.animal }));
  return panels.map((p) => `<a href="${href}">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="${base}/${p}-phone-light.svg">
    <source media="(max-width: 600px)" srcset="${base}/${p}-phone-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="${base}/${p}-light.svg">
    <img src="${base}/${p}-dark.svg" width="100%" alt="${ALT[p](user)}">
  </picture>
</a>`).join("\n\n");
}
