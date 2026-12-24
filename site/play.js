import { RULES, animalAt, newRound, percent, plant, rank, step, thumb } from "./src/game.js";
import { pixelText, textWidth } from "./src/pixel.js";
import { boast, challengeUrl, verdict } from "./src/share.js";
import { resolveTheme } from "./src/themes.js";
import { esc, thousands } from "./src/util.js";
import { download, paintCard, send } from "./picture.js";
import { Observatory } from "./observatory.js";
import { HUD, Scene } from "./scene.js";

/** The game: a dialog over the page, what the player's hands do, and one clock. */
const $ = (s) => document.querySelector(s);
const TICK = 1 / 120;
const STEER = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const BEAM = new Set(["Space", "ArrowDown", "KeyS"]);

const dialog = $("#game");
const canvas = $("#pasture");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const coarse = matchMedia("(pointer: coarse)");

/** The best this browser has seen, per field. Kept here and sent nowhere. */
const best = {
  read(login) { try { return Number(JSON.parse(localStorage.getItem("mootrics-best") ?? "{}")[login]) || 0; } catch { return 0; } },
  keep(login, score) { try { localStorage.setItem("mootrics-best", JSON.stringify({ ...JSON.parse(localStorage.getItem("mootrics-best") ?? "{}"), [login]: score })); } catch { /* a private window plays without a memory */ } },
};

/** A theme with drawing code of its own plays in it too. */
const PLACES = { observatory: Observatory };
const place = (canvas, options) => new (PLACES[options.theme.name] ?? Scene)(canvas, options);

/** What the bar says about the hands, the longest wording first: a narrow window can still have a keyboard. */
export const WORDS = {
  touch: { how: ["Touch and hold to beam. Mind GUARD", "Hold to beam. Mind GUARD", "Touch and hold\nMind GUARD"], paused: ["Paused. Touch to go on", "Touch to go on"] },
  keys: { how: ["Arrows or mouse to fly. Hold space or click to beam. Mind GUARD", "Arrows to fly, space to beam. Mind GUARD", "Arrows to fly, space to beam\nMind GUARD", "Arrows and space\nMind GUARD"], paused: ["Paused. Press P to go on", "Press P to go on"] },
};
const words = (what) => WORDS[coarse.matches ? "touch" : "keys"][what].map((w) => w.replace("GUARD", game.scene.voice.guard));

/** Whose year it is and what there is to beat, the longest wording first. */
export function goal({ login, beat, total }) {
  const rob = `Rob ${login}`;
  if (!beat) return [`${rob} in ${RULES.seconds} seconds`, rob];
  const score = beat === total ? `Take all ${thousands(beat)}` : `Beat ${thousands(beat)}`;
  return [`${rob}. ${score}`, `${rob}\n${score}`];
}
/** What to call a field that is nobody's. */
const madeUp = () => `a made-up ${game.scene.voice.place}`;
const whose = () => (game.real ? game.field.login : madeUp());

let game = null;

/**
 * Opens the game on a year. `real` says whether it is somebody's and `own` whether it is the player's,
 * `look` is what the address keeps, and `beat` is a score somebody sent along that fits in this field.
 */
export function play({ model, real, own, look, mode, beat = 0, onLeave }) {
  if (game || leaving) return;
  const theme = resolveTheme(look.theme, mode);
  const field = plant(model);
  const scene = place(canvas, { theme, animal: look.animal, model, field, calm: calm.matches });
  scene.beat = beat;
  game = { field, scene, look, mode, real, theme, onLeave, beat, keys: new Set(), held: new Set(), pointer: null, mouse: null, last: 0, owed: 0, freeze: 0, paused: false };
  if (!dialog.open) dialog.showModal();
  if (!inHistory()) history.pushState({ ...history.state, game: true }, "");
  document.documentElement.classList.add("playing");
  $("#yours").textContent = own ? "Try a friend\u2019s" : "Play yours";
  fit();
  start();
  game.frame = requestAnimationFrame(tick);
}

function start() {
  Object.assign(game, { round: newRound(game.field), pointer: null, owed: 0, freeze: 0, paused: false, ended: false, beaming: false, ahead: false });
  game.keys.clear();
  game.scene.reset();
  $("#ending").hidden = true;
  canvas.focus();
  invite();
}

/** Whose year it is, what to beat and how to play, in the bar, until the player plays. */
function invite() {
  const touch = coarse.matches;
  const aim = goal({ login: whose(), beat: game.beat, total: game.field.total });
  game.scene.hint = touch;
  game.scene.tell(words("how"), { for: Infinity, lead: aim });
  announce(`${aim[0]}. ${touch ? "Touch an animal and hold to beam it up." : "Left and right arrows fly, hold space to beam."} Mind ${game.scene.voice.guard}. The clock starts with your first beam.`);
}

const announce = (text) => { $("#game-status").textContent = text; };

function fit() {
  const { clientWidth, clientHeight } = dialog;
  game.scene.resize(clientWidth, clientHeight, devicePixelRatio || 1);
  dialog.style.setProperty("--hud", `${HUD * game.scene.css}px`);
  dialog.style.setProperty("--below", `${Math.max(game.scene.below, 0) * game.scene.css}px`);
  dialog.classList.toggle("tall", Boolean(game.scene.map));
}

// --- one clock ------------------------------------------------------------------------------------
function tick(now) {
  if (!game) return;
  game.frame = requestAnimationFrame(tick);
  // A slow frame slows the round down. It never makes the ship jump.
  const dt = Math.min((now - (game.last || now)) / 1000, 0.1);
  game.last = now;
  if (game.paused) return;
  const { round, scene } = game;
  game.freeze = Math.max(0, game.freeze - dt);
  if (game.freeze === 0) {
    game.owed += dt;
    while (game.owed >= TICK) {
      game.owed -= TICK;
      step(round, input(round), TICK);
      if (round.events.length) hear(round);
    }
  }
  scene.update(round, dt);
  scene.draw(round, now / 1000);
}

function hear(round) {
  const { scene } = game;
  scene.hear(round);
  for (const e of round.events) {
    // Time stands still for a blink when the dog closes its teeth, on something or on nothing.
    if (!calm.matches && e.type === "bite") game.freeze = 0.1;
    if (!calm.matches && e.type === "close") game.freeze = 0.05;
    if (e.type === "go") { scene.hint = false; announce(""); }
    if (e.type === "hurry") announce("Ten seconds left.");
    if (e.type === "taken" && scene.beat && round.taken > scene.beat && !game.ahead) { game.ahead = true; scene.tell("You are ahead", { loud: true }); }
    if (e.type === "over" && !game.ended) { game.ended = true; const mine = round; setTimeout(() => { if (game?.round === mine) end(); }, calm.matches ? 300 : 900); }
  }
}

// --- hands ---------------------------------------------------------------------------------------------
function input(round) {
  const { keys, pointer, mouse } = game;
  const steer = [...keys].reduce((sum, code) => sum + (STEER[code] ?? 0), 0);
  const held = [...keys].some((code) => BEAM.has(code));
  if (steer || held) { game.mouse = null; game.typed = true; return { steer: Math.sign(steer), aim: null, beam: held }; }
  if (pointer) {
    const aim = pointer.strip ? animalAt(round, game.scene.locate(pointer.x, pointer.y).x) : pointer.from + (pointer.x - pointer.start) / game.scene.css * 1.3;
    game.beaming = thumb(round, aim, game.beaming);
    return { aim, beam: game.beaming };
  }
  if (mouse) return { aim: game.scene.locate(mouse.x, mouse.y).x, beam: mouse.down };
  return { steer: 0, aim: null, beam: false };
}

const spot = (e) => { const box = canvas.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top }; };

canvas.addEventListener("pointerdown", (e) => {
  if (!game || resume()) return;
  e.preventDefault();
  canvas.focus();
  if (e.pointerType === "mouse") { if (e.button === 0) { canvas.setPointerCapture(e.pointerId); game.mouse = { ...spot(e), down: true }; } return; }
  if (game.pointer) return;
  canvas.setPointerCapture(e.pointerId);
  const at = spot(e);
  const { strip, x } = game.scene.locate(at.x, at.y);
  // Touching an animal means that animal, wherever the view goes while the ship is on its way.
  game.pointer = { id: e.pointerId, ...at, start: at.x, strip, from: animalAt(game.round, x) };
  game.beaming = false;
});
canvas.addEventListener("pointermove", (e) => {
  if (!game) return;
  if (e.pointerType === "mouse") {
    const at = spot(e);
    // A mouse that is only nudged does not take over from the arrow keys.
    if (game.typed === true) game.typed = at;
    if (game.typed && !e.buttons && Math.hypot(at.x - game.typed.x, at.y - game.typed.y) < 40) return;
    game.typed = null;
    game.mouse = { ...at, down: Boolean(e.buttons & 1) };
    return;
  }
  if (game.pointer?.id === e.pointerId) Object.assign(game.pointer, spot(e));
});
for (const type of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(type, (e) => {
    if (!game) return;
    if (e.pointerType === "mouse") { if (game.mouse) game.mouse.down = false; return; }
    if (game.pointer?.id === e.pointerId) { game.pointer = null; game.beaming = false; }
  });
}
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

dialog.addEventListener("keydown", (e) => {
  game?.held.add(e.code);
  if (!game || e.target.closest("button") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!(e.code in STEER) && !BEAM.has(e.code) && e.code !== "KeyP") return;
  e.preventDefault();
  if (game.paused) { if (!e.repeat) resume(); return; }
  if (e.code === "KeyP") return pause();
  game.keys.add(e.code);
});
addEventListener("keyup", (e) => { game?.keys.delete(e.code); game?.held.delete(e.code); });

// --- leaving it for a moment, or for good -------------------------------------------------------------------
function pause() {
  if (!game || game.paused || game.round.phase === "over") return;
  game.paused = true;
  game.keys.clear();
  game.held.clear();
  game.pointer = null;
  if (game.mouse) game.mouse.down = false;
  game.news = game.scene.news;
  game.scene.tell(words("paused"), { for: Infinity });
  game.scene.news.age = 1;
  game.scene.draw(game.round, game.last / 1000);
  announce("Paused.");
}
/** Whether this was the touch or key that ended a pause, which should not also fly the ship. */
function resume() {
  if (!game.paused) return false;
  Object.assign(game, { paused: false, last: 0, owed: 0 });
  game.scene.news = game.news;
  announce("");
  return true;
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
addEventListener("blur", pause);
addEventListener("resize", () => { if (game) { fit(); game.scene.follow(game.round, 1); game.scene.draw(game.round, game.last / 1000); } });

// The way back on a phone, or a browser's own button, leaves the game and not the page: the game has
// an entry of its own in the history, right after the page's. It goes when the game does, and only then
// is the page back on the entry whose address it writes.
const inHistory = () => history.state?.game === true;
let leaving = false;
addEventListener("popstate", () => { if (game && !inHistory()) dialog.close(); });
dialog.addEventListener("close", () => {
  if (!game) return;
  cancelAnimationFrame(game.frame);
  const { onLeave } = game;
  game = null;
  const left = () => {
    leaving = false;
    document.documentElement.classList.remove("playing");
    onLeave?.();
  };
  if (!inHistory()) return left();
  leaving = true;
  addEventListener("popstate", left, { once: true });
  history.back();
});
$("#leave").addEventListener("click", () => dialog.close());

// --- how it went ---------------------------------------------------------------------------------------------
function end() {
  const { round, field, theme, real, beat } = game;
  const score = round.taken;
  const before = best.read(field.login);
  if (real && score > before) best.keep(field.login, score);
  const share = percent(round);
  const digits = thousands(score);
  $("#ending-score").innerHTML = theme.grass
    ? `<svg viewBox="0 0 ${textWidth(digits, 2)} 10" shape-rendering="crispEdges" role="img" aria-label="${digits}">${pixelText(digits, 0, 0, { px: 2, fill: theme.accent })}</svg>`
    : esc(digits);
  $("#ending-line").textContent = `${score === 1 ? "contribution" : "contributions"} stolen from ${whose()}. That is ${share}% of the year.`;
  const more = beat ? verdict(score, beat, field.total)
    : before && score > before ? `Your best here. It was ${thousands(before)}.` : before > score ? `Your best here is ${thousands(before)}.` : "";
  $("#ending-more").textContent = [rank(round, game.scene.voice.place), more].filter(Boolean).join(" ");
  $("#ending").hidden = false;
  announce(`${digits} ${$("#ending-line").textContent} ${$("#ending-more").textContent}`);
  // The bell often rings with the space bar down. A button that took the focus now would read that as "play again".
  $("#ending").focus({ preventScroll: true });
  const mine = round;
  const ready = () => {
    if (game?.round !== mine || document.activeElement !== $("#ending")) return;
    if (game.held.size) return setTimeout(ready, 150);
    if (!coarse.matches) $("#again").focus({ preventScroll: true });
  };
  setTimeout(ready, 1000);
}

$("#again").addEventListener("click", start);
$("#yours").addEventListener("click", () => { const { onLeave } = game; game.onLeave = () => onLeave?.({ yours: true }); dialog.close(); });

async function answer(button, work, sorry) {
  const label = button.dataset.label ??= button.textContent;
  button.disabled = true;
  try { const done = await work(); if (done) button.textContent = done; } catch { button.textContent = sorry; }
  button.disabled = false;
  setTimeout(() => { button.textContent = label; }, 1800);
}
$("#dare").addEventListener("click", (e) => {
  const { round, field, look, real } = game;
  answer(e.currentTarget, () => send({ text: boast(round.taken, whose()), url: challengeUrl(real ? field.login : "", look, round.taken, location.origin + location.pathname) }), "Not allowed here");
});
$("#keep").addEventListener("click", (e) => {
  const { round, field, theme, real, look } = game;
  answer(e.currentTarget, async () => {
    const photo = document.createElement("canvas");
    place(photo, { theme, animal: look.animal, model: game.scene.model, field, calm: true }).photograph(round);
    const words = { theme, title: `${thousands(round.taken)} stolen from ${whose()}`, line: `${percent(round)}% of the year in ${RULES.seconds} seconds`, call: "Beat me at" };
    download(await paintCard(words, [photo]), `mootrics-${real ? field.login : "sample"}-${round.taken}.png`);
    return "Saved";
  }, "Did not work");
});
