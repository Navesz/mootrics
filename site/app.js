import { OPTIONS, PANELS, THEMES, buildModel, panelsOf, parseOptions, renderPanel, sampleProfile, snippet } from "./src/index.js";
import { ANIMALS, ANIMAL_BOX } from "./src/sprites.js";
import { pixelText, sprite, textWidth } from "./src/pixel.js";
import { contrast } from "./src/util.js";

const $ = (s) => document.querySelector(s);
const LANG = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Java: "#b07219", Go: "#00ADD8", Rust: "#dea584", C: "#555555", "C++": "#f34b7d", "C#": "#178600", PHP: "#4F5D95", Ruby: "#701516", Swift: "#F05138", Kotlin: "#A97BFF", Dart: "#00B4AB", HTML: "#e34c26", CSS: "#663399", SCSS: "#c6538c", Shell: "#89e051", PowerShell: "#012456", Lua: "#000080", Luau: "#00A2FF", Vue: "#41b883", Svelte: "#ff3e00", Astro: "#ff5a03", Elixir: "#6e4a7e", Haskell: "#5e5086", Scala: "#c22d40", Clojure: "#db5855", Zig: "#ec915c", Nix: "#7e7eff", R: "#198CE7", Julia: "#a270ba", Perl: "#0298c3", "Jupyter Notebook": "#DA5B0B", "Vim Script": "#199f4b", "Emacs Lisp": "#c065db", TeX: "#3D6117", Dockerfile: "#384d54", Makefile: "#427819", OCaml: "#ef7a08", "Objective-C": "#438eff", Assembly: "#6E4C13", Lean: "#4a7ad9" };
const PANEL_NAMES = { abduction: "Abduction", rhythm: "Weeks", herd: "Languages", stars: "Repositories" };

const params = new URLSearchParams(location.search);
const state = {
  login: "", raw: sampleProfile(),
  theme: "pasture", animal: "cow", panels: ["abduction"], herd: 7, speed: 1, title: "", headline: "", subline: "",
  mode: matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark", phone: false,
};
/** What gets drawn: the images you picked that this theme has, or its main one. */
const panels = () => {
  const offered = panelsOf(state.theme);
  const picked = offered.filter((p) => state.panels.includes(p));
  return picked.length ? picked : [offered[0]];
};
// A shared link restores the look; anything invalid in it is simply ignored.
for (const key of ["theme", "animal", "panels", "herd", "speed"]) {
  if (!params.has(key)) continue;
  try { state[key] = parseOptions({ [key]: params.get(key) })[key]; } catch { /* keep the default */ }
}

// --- controls ---------------------------------------------------------------
const chip = (type, name, value, inner) =>
  `<label class="chip"><input type="${type}" name="${name}" value="${value}"><span>${inner}</span></label>`;
$("#themes").innerHTML = Object.entries(THEMES).map(([id, t]) => {
  const c = t.dark;
  const cells = c.grass ? [c.sky[1], c.sky[4], c.orb, c.beam, ...c.grass.slice(1)] : [c.sky[1], c.sky[2], c.star, c.accent2, c.uiLine, c.accent3, c.accent, c.text];
  return chip("radio", "theme", id, `<svg viewBox="0 0 28 14" style="height:16px" aria-hidden="true">${cells.map((f, i) => `<rect x="${(i % 4) * 7}" y="${i > 3 ? 7 : 0}" width="7" height="7" fill="${f}"/>`).join("")}</svg>${t.label}`);
}).join("");
$("#animals").innerHTML = Object.entries(ANIMALS).map(([id, a]) => chip("radio", "animal", id,
  `<svg viewBox="0 0 ${ANIMAL_BOX.w * 2} ${ANIMAL_BOX.h * 2}" aria-hidden="true" shape-rendering="crispEdges">${sprite(a.body, a.colors, { x: ANIMAL_BOX.bodyX * 2 })}${sprite(a.head, a.colors)}</svg>${id[0].toUpperCase()}${id.slice(1)}`)).join("");
$("#panels").innerHTML = PANELS.map((id) => chip("checkbox", "panels", id, PANEL_NAMES[id])).join("");
for (const el of document.querySelectorAll("[name=theme],[name=animal],[name=mode]")) el.checked = state[el.name] === el.value;
$("#herd").value = state.herd;
$("#speed").value = state.speed;

document.querySelector(".controls").addEventListener("input", (e) => {
  const el = e.target;
  if (["theme", "animal", "mode"].includes(el.name)) state[el.name] = el.value;
  else if (el.name === "panels") {
    const on = [...document.querySelectorAll("[name=panels]:checked:enabled")].map((i) => i.value);
    if (on.length === 0) { el.checked = true; return; }
    state.panels = on;
  } else if (el.id === "phone") state.phone = el.checked;
  else if (el.type === "range") state[el.id] = Number(el.value);
  else state[el.id] = el.value;
  draw();
});

// --- drawing ----------------------------------------------------------------
let urls = [];
function draw() {
  const options = parseOptions({
    theme: state.theme, animal: state.animal, panels: panels(), herd: state.herd, speed: state.speed, title: state.title, headline: state.headline, subline: state.subline,
  });
  const model = buildModel(state.raw);
  const old = urls;
  urls = [];
  const box = $("#preview");
  box.classList.toggle("phone", state.phone || innerWidth <= 600);
  box.replaceChildren(...options.panels.map((name) => {
    // Shown through <img>, exactly how GitHub shows it, so what works here works there.
    const svg = renderPanel(name, model, options, { mode: state.mode, layout: state.phone || innerWidth <= 600 ? "phone" : "wide" });
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    img.alt = new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("desc")?.textContent ?? name;
    urls.push(img.src);
    return img;
  }));
  setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 1000);
  $("#herd-out").textContent = state.herd;
  $("#speed-out").textContent = `${state.speed}x`;
  offer();
  dress();
  code();
}

/** Settings a theme has no use for are switched off instead of quietly doing nothing. */
function offer() {
  const offered = panelsOf(state.theme);
  const drawn = panels();
  for (const el of document.querySelectorAll("[name=panels]")) {
    el.disabled = !offered.includes(el.value);
    el.checked = drawn.includes(el.value);
  }
  const animals = offered.includes("abduction");
  $("#animals").closest("fieldset").disabled = !animals;
  $("#herd").disabled = !animals;
  $("#subline-row").hidden = animals || !drawn.includes("stars");
  $("#about").textContent = THEMES[state.theme].about;
}

function dress() {
  const t = THEMES[state.theme][state.mode];
  const root = document.documentElement.style;
  const dark = contrast("#000000", t.accent) > contrast("#ffffff", t.accent);
  for (const [k, v] of Object.entries({ ui: t.ui, line: t.uiLine, text: t.text, muted: t.muted, accent: t.accent, accent2: t.accent2, sky0: t.sky[0], sky1: t.sky[2], "on-accent": dark ? "#000" : "#fff" })) root.setProperty(`--${k}`, v);
  root.colorScheme = state.mode;
  const w = textWidth("MOOTRICS", 4);
  $(".mark").innerHTML = `<svg viewBox="0 0 ${w} 20" shape-rendering="crispEdges" aria-hidden="true">${pixelText("MOOTRICS", 0, 0, { px: 4, fill: t.accent })}</svg>`;
}

const settings = () => (panelsOf(state.theme).includes("abduction") ? ["theme", "animal", "herd", "speed"] : ["theme", "speed"]);
const quote = (v) => JSON.stringify(v);
function workflow() {
  const lines = [];
  const offered = panelsOf(state.theme);
  if (panels().join() !== offered[0]) lines.push(`panels: ${panels().length === offered.length ? "all" : panels().join(", ")}`);
  for (const key of settings()) if (state[key] !== OPTIONS[key].default) lines.push(`${key}: ${state[key]}`);
  for (const key of ["title", "headline", "subline"]) if (state[key].trim()) lines.push(`${key}: ${quote(state[key].trim())}`);
  const inputs = lines.length ? `\n        with:\n${lines.map((l) => `          ${l}`).join("\n")}` : "";
  return `name: mootrics
on:
  schedule:
    - cron: "${minute()} 5 * * *"
  workflow_dispatch:
  push:
    paths: [.github/workflows/mootrics.yml]
permissions:
  contents: write
jobs:
  draw:
    runs-on: ubuntu-latest
    steps:
      - uses: Navesz/mootrics@v1${inputs}
`;
}
/** Spreads everyone's daily run over the hour instead of hitting GitHub all at once. */
const minute = () => [...(state.login || "cow")].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 60, 7);

function code() {
  const login = state.login || "YOUR-USERNAME";
  $("#workflow").textContent = workflow();
  $("#readme").textContent = snippet(login, panels());
  $("#new-repo").href = `https://github.com/new?name=${encodeURIComponent(state.login)}`;
  $("#new-file").href = state.login
    ? `https://github.com/${login}/${login}/new/main?filename=${encodeURIComponent(".github/workflows/mootrics.yml")}&value=${encodeURIComponent(workflow())}`
    : "#who";
  const q = new URLSearchParams();
  if (state.login) q.set("u", state.login);
  for (const key of settings()) if (state[key] !== OPTIONS[key].default) q.set(key, state[key]);
  if (panels().join() !== panelsOf(state.theme)[0]) q.set("panels", panels().join(","));
  history.replaceState(null, "", q.size ? `?${q}` : location.pathname);
}

for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($(`#${button.dataset.copy}`).textContent);
      button.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren($(`#${button.dataset.copy}`));
      button.textContent = "Selected, press Ctrl+C";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 1800);
  });
}
$("#new-file").addEventListener("click", (e) => {
  if (state.login) return;
  e.preventDefault();
  say("Type your username first, so the link knows where to go.", true);
  $("#login").focus();
});

// --- reading a profile --------------------------------------------------------
function say(text, bad = false) {
  $("#status").textContent = text;
  $("#status").classList.toggle("bad", bad);
}

async function read(login) {
  const get = (url) => fetch(url, { signal: AbortSignal.timeout(15000) });
  const [days, user, repos] = await Promise.all([
    get(`https://github-contributions-api.jogruber.de/v4/${login}?y=last`),
    get(`https://api.github.com/users/${login}`).catch(() => null),
    get(`https://api.github.com/users/${login}/repos?per_page=100&sort=pushed&type=owner`).catch(() => null),
  ]);
  if (days.status === 404) throw new Error(`GitHub has no user called "${login}".`);
  if (!days.ok) throw new Error("The contribution service is not answering right now. Try again in a minute.");
  const calendar = await days.json();
  const profile = user?.ok ? await user.json() : {};
  const list = repos?.ok ? await repos.json() : [];
  return {
    partial: !repos?.ok,
    login: profile.login ?? login, name: profile.name ?? null, total: calendar.total.lastYear, days: calendar.contributions, stats: {},
    repos: list.filter((r) => !r.fork).map((r) => ({
      name: r.name, stars: r.stargazers_count, pushedAt: r.pushed_at ?? r.created_at, size: r.size * 1024,
      languages: r.language ? [{ name: r.language, size: r.size * 1024 + 1, color: LANG[r.language] ?? null }] : [],
    })),
  };
}

let turn = 0;
async function show(login) {
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login)) return say("That is not a GitHub username. Letters, numbers and single hyphens only.", true);
  const mine = ++turn;
  say("Looking for cows…");
  $("#preview").classList.add("busy");
  try {
    const raw = await read(login);
    if (mine !== turn) return; // a newer search won
    state.raw = raw;
    state.login = raw.login;
    const n = raw.total.toLocaleString("en-US");
    say(raw.partial
      ? `${n} contributions. GitHub is rate limiting this network, so repositories and languages are missing here. The Action is not affected.`
      : raw.total === 0 ? "No public contributions in the last year. The aliens came anyway." : `${n} contributions of prime grass.`, raw.partial);
    draw();
  } catch (error) {
    if (mine !== turn) return;
    say(error.name === "TimeoutError" || error instanceof TypeError ? "Could not reach the contribution service. Check your connection and try again." : error.message, true);
  } finally {
    if (mine === turn) $("#preview").classList.remove("busy");
  }
}

$("#who").addEventListener("submit", (e) => {
  e.preventDefault();
  const login = $("#login").value.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/^@|\/.*$/g, "");
  if (!login) return say("Type a GitHub username first.", true);
  $("#login").value = login;
  show(login);
});

let narrow = innerWidth <= 600;
addEventListener("resize", () => { if (narrow !== innerWidth <= 600) { narrow = innerWidth <= 600; draw(); } });

draw();
say("This field is made up. Type a username to see a real one.");
if (params.get("u")) { $("#login").value = params.get("u"); show(params.get("u")); }
