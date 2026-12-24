import { PANELS, THEMES, buildModel, fieldUrl, newFileUrl, panelsOf, parseOptions, renderPanel, sampleProfile, snippet, workflow } from "./src/index.js";
import { fetchPublicProfile } from "./src/public.js";
import { ANIMALS, ANIMAL_BOX, MINI_UFO } from "./src/sprites.js";
import { pixelText, sprite, textWidth } from "./src/pixel.js";
import { resolveTheme } from "./src/themes.js";
import { plant } from "./src/game.js";
import { challengeUrl, dareIn, dareLines, fairDare, still } from "./src/share.js";
import { contrast, thousands } from "./src/util.js";
import { download, paintCard, rasterize, send } from "./picture.js";
import { play } from "./play.js";

const $ = (s) => document.querySelector(s);
const PANEL_NAMES = { abduction: "Abduction", rhythm: "Weeks", herd: "Languages", stars: "Repositories" };

const HEADLINE = ["Your contribution graph is a pasture.", "Something is stealing the cows."];
/** The images that show repositories, and would show none when GitHub did not list them. */
const ABOUT_REPOS = new Set(["herd", "stars"]);

const USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

const params = new URLSearchParams(location.search);
/** A score somebody sent along with the field. */
let dare = dareIn(params);
let playNow = dare > 0 || params.get("play") === "1";
/** Whose field the address asks for, until it is on screen. */
let wanted = USERNAME.test(params.get("u") ?? "") ? params.get("u") : "";
const state = {
  login: "", raw: sampleProfile(), home: { found: null, name: "", branch: "main" },
  // Whether this is somebody else's field. The history entry stays in this tab, so it tells a reload from a link that was followed.
  guest: wanted !== "" && history.state?.mine !== true,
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
const settings = () => parseOptions({
  theme: state.theme, animal: state.animal, panels: panels(), herd: state.herd, speed: state.speed, title: state.title, headline: state.headline, subline: state.subline,
});
let urls = [];
function draw() {
  const options = settings();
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
  $("#play").innerHTML = `<svg viewBox="0 0 32 14" shape-rendering="crispEdges" aria-hidden="true">${sprite(MINI_UFO, { G: "currentColor", H: "currentColor", M: "currentColor", D: "currentColor", L: "currentColor" })}</svg>${t.grass ? "Steal them yourself" : "Steal the stars"}`;
  const root = document.documentElement.style;
  const dark = contrast("#000000", t.accent) > contrast("#ffffff", t.accent);
  for (const [k, v] of Object.entries({ ui: t.ui, line: t.uiLine, text: t.text, muted: t.muted, accent: t.accent, accent2: t.accent2, sky0: t.sky[0], sky1: t.sky[2], "on-accent": dark ? "#000" : "#fff" })) root.setProperty(`--${k}`, v);
  root.colorScheme = state.mode;
  const w = textWidth("MOOTRICS", 4);
  $(".mark").innerHTML = `<svg viewBox="0 0 ${w} 20" shape-rendering="crispEdges" aria-hidden="true">${pixelText("MOOTRICS", 0, 0, { px: 4, fill: t.accent })}</svg>`;
}

/** Fills the three steps in for whoever owns the field. A visitor who followed a picture gets blanks, not somebody else's address. */
function code() {
  const login = state.guest ? "" : state.login;
  const look = { ...state, panels: panels() };
  const file = workflow(login, look);
  $("#workflow").textContent = file;
  $("#readme").textContent = snippet(login || "YOUR-USERNAME", look.panels, { repo: login ? state.home.name : undefined, look });
  $("#new-file").href = login ? newFileUrl(login, state.home, file) : "#who";
  $("#repo").dataset.state = !login || state.home.found === null ? "unknown" : state.home.found ? "ready" : "missing";
  $("#repo-link").href = `https://github.com/${login}/${state.home.name}`;
  for (const el of document.querySelectorAll("[data-repo]")) el.textContent = `${login}/${state.home.name}`;
  for (const el of document.querySelectorAll("[data-new-repo]")) el.href = `https://github.com/new?name=${encodeURIComponent(login)}`;
  const address = location.origin + location.pathname;
  history.replaceState({ ...history.state, mine: !state.guest }, "", dare ? challengeUrl(state.login || wanted, look, dare, address) : fieldUrl(state.login || wanted, look, address));
}

/** What there is to steal in the field on the screen. */
const stock = () => plant(buildModel(state.raw)).total;

/** Somebody who clicked a picture on a profile is looking at another person's field, and wants their own. */
function greet() {
  const whose = state.login || wanted;
  // Until the field the address asks for is here, there is nothing to hold the score against.
  const total = wanted && !state.login ? 0 : stock();
  const [first, second] = dare ? dareLines(dare, whose || "a made-up farm", total) : state.guest ? [`This is ${whose}\u2019s field.`, "Now see yours."] : HEADLINE;
  $("h1").classList.toggle("guest", state.guest || dare > 0);
  $("h1").replaceChildren(`${first} `, document.createElement("br"), second);
}

/** Drops a score nobody could have in this field, and answers what to say about that. */
function weigh() {
  const sent = dare;
  dare = fairDare(sent, stock());
  return dare === sent ? "" : " The score in the link is more than that, so it was left out.";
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

// --- passing it on ------------------------------------------------------------
/** Runs what a button promises and says how it went on the button itself. */
function act(button, work, sorry) {
  const label = button.textContent;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const done = await work();
      if (done) button.textContent = done;
    } catch { say(sorry, true); }
    button.disabled = false;
    setTimeout(() => { button.textContent = label; }, 1800);
  });
}
act($("#copy-link"), () => send({ url: fieldUrl(state.login, { ...state, panels: panels() }, location.origin + location.pathname) }), "This browser does not let a page copy. The address bar has the same link.");
/** Always the wide drawing, which a phone's own is too narrow for, with every image that is on screen. */
act($("#save-picture"), async () => {
  const options = settings();
  const model = buildModel(state.raw);
  // The page can say what is missing. A picture goes places where nobody says it.
  const wrong = options.panels.filter((name) => state.raw.partial && ABOUT_REPOS.has(name));
  const right = options.panels.filter((name) => !wrong.includes(name));
  if (wrong.length) {
    const names = wrong.map((name) => PANEL_NAMES[name]).join(" and ");
    say(`GitHub is not listing repositories for this network right now, ${right.length ? `so the picture was saved without ${names}.` : `and a picture of ${names} would be wrong. Pick another image to save one.`}`, true);
  }
  if (!right.length) return "Not saved";
  const pictures = await Promise.all(right.map((name) => rasterize(still(renderPanel(name, model, options, { mode: state.mode })))));
  const t = resolveTheme(state.theme, state.mode);
  const line = `${thousands(model.total)} contributions in a year`;
  download(await paintCard({ theme: t, title: model.login, line, call: "See your own field at" }, pictures), `mootrics-${state.login || "sample"}.png`);
  return "Saved";
}, "The picture could not be made. A screenshot works too.");

// --- the game -------------------------------------------------------------------
function open() {
  const bare = state.raw.days.every((d) => d.count === 0);
  if (bare) say("There is nothing to steal in this field, so you are flying over a made-up one.");
  play({
    model: buildModel(bare ? sampleProfile() : state.raw), real: state.login !== "" && !bare, own: state.login !== "" && !state.guest, look: { theme: state.theme, animal: state.animal }, mode: state.mode, beat: dare,
    onLeave({ yours } = {}) {
      if (!yours) return $("#play").focus();
      dare = 0;
      playNow = true;
      greet();
      code();
      $("#login").focus();
      $("#login").select();
    },
  });
}
$("#play").addEventListener("click", open);

$("#new-file").addEventListener("click", (e) => {
  if (state.login && !state.guest) return;
  e.preventDefault();
  say("Type your username first, so the link knows where to go.", true);
  $("#login").focus();
});

// --- reading a profile --------------------------------------------------------
function say(text, bad = false) {
  $("#status").textContent = text;
  $("#status").classList.toggle("bad", bad);
}

let turn = 0;
/** There is no field to show. Nobody's is on the screen yet, so neither a score nor a game that was waiting for it is left. */
function miss(why) {
  playNow = false;
  if (state.login === "") {
    state.guest = false;
    dare = 0;
    greet();
  }
  say(why, true);
}
async function show(login, { guest = false } = {}) {
  if (!USERNAME.test(login)) {
    miss("That is not a GitHub username. Letters, numbers and single hyphens only.");
    return code();
  }
  const mine = ++turn;
  if (login !== wanted) dare = 0;
  say("Looking for cows…");
  $("#preview").classList.add("busy");
  try {
    const raw = await fetchPublicProfile(login);
    if (mine !== turn) return; // a newer search won
    Object.assign(state, { raw, login: raw.login, home: raw.home, guest });
    const note = weigh();
    greet();
    const n = raw.total.toLocaleString("en-US");
    say((raw.partial
      ? `${n} contributions. GitHub is rate limiting this network, so repositories and languages are missing here. The Action is not affected.`
      : raw.total === 0 ? "No public contributions in the last year. The aliens came anyway." : `${n} contributions of prime grass.`) + note, raw.partial);
    draw();
    if (playNow) open();
    playNow = false;
  } catch (error) {
    if (mine !== turn) return;
    const away = error.name === "TimeoutError" || error instanceof TypeError ? "Could not reach the contribution service. Check your connection and try again." : error.message;
    miss(state.login ? away : `${away} The field below is made up, and you can still fly over it.`);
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

const note = wanted ? "" : weigh();
greet();
draw();
say(`This field is made up. Type a username to see a real one.${note}`);
if (playNow && !params.get("u")) { playNow = false; open(); }
if (params.get("u")) {
  if (!state.guest) $("#login").value = params.get("u");
  show(params.get("u"), { guest: state.guest });
}
