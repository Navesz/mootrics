import { P, pixelText, rect, sprite, textWidth } from "../pixel.js";
import {
  ANIMALS, ANIMAL_BOX, BARN, CHUTE, CLOUD, LIFE, MILL_BLADES, MILL_TOWER, SILO, TREE, UFO,
} from "../sprites.js";
import { Timeline } from "../timeline.js";
import { nameplate, pickName } from "./chrome.js";
import { clamp, dayLabel, esc, hashString, mix, monthTicks, mulberry32, round, thousands } from "../util.js";

const CELL = 16;
const TILE = 14;
const HUD = 30;
const HORIZON = 152;
const FIELD = 164;
const UFO_Y = 86;
const HATCH_Y = UFO_Y + 14;
const LIFE_STEP = 18;

/**
 * The herd stands on the busiest days. Days are taken by count, skipping any that
 * would put two animals on top of each other, and then sorted by date so the ship
 * sweeps the year from left to right.
 */
export function pickDays(cells, count, minGap = 3) {
  const ranked = cells
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count || (a.date < b.date ? 1 : -1));
  const chosen = [];
  for (const cell of ranked) {
    if (chosen.length === count) break;
    if (chosen.every((c) => Math.abs(c.col - cell.col) >= minGap)) chosen.push(cell);
  }
  return chosen.sort((a, b) => a.col - b.col);
}

function sky(t, W, rand) {
  const top = HUD;
  const height = HORIZON - top;
  const band = Math.ceil(height / t.sky.length / P) * P;
  let out = "";
  t.sky.forEach((color, i) => {
    out += `<rect x="0" y="${top + i * band}" width="${W}" height="${band + P}" fill="${color}"/>`;
    if (i > 0 && color !== t.sky[i - 1]) {
      out += `<rect x="0" y="${top + i * band}" width="${W}" height="${P * 2}" fill="url(#d${i})"/>`;
    }
  });
  const defs = t.sky
    .map((color, i) => i === 0 ? "" :
      `<pattern id="d${i}" width="4" height="4" patternUnits="userSpaceOnUse">` +
      `<path fill="${t.sky[i - 1]}" d="${rect(0, 0, 2, 2)}${rect(2, 2, 2, 2)}"/></pattern>`)
    .join("");

  if (t.id === "dark") {
    const tiers = ["", "", ""];
    const n = Math.round(W / 9);
    for (let i = 0; i < n; i++) {
      const x = Math.floor((rand() * W) / P) * P;
      const y = top + Math.floor((rand() ** 1.5 * (height - 34)) / P) * P;
      tiers[i % 3] += rect(x, y, P, P);
    }
    out += tiers.map((d, i) => `<path class="tw tw${i}" fill="${t.star}" d="${d}"/>`).join("");
  }
  return { defs, out };
}

function orb(t, x, y, r) {
  let body = "";
  let shade = "";
  for (let dy = -r; dy < r; dy += P) {
    const half = Math.floor(Math.sqrt(r * r - (dy + 1) ** 2) / P) * P;
    body += rect(x - half, y + dy, half * 2, P);
    const cut = Math.floor((half * 0.42) / P) * P;
    if (cut > 0 && dy > -r * 0.55) shade += rect(x + half - cut, y + dy, cut, P);
  }
  const craters = t.id === "dark"
    ? rect(x - 12, y - 8, 8, 6) + rect(x - 2, y + 4, 6, 4) + rect(x - 14, y + 8, 4, 4)
    : "";
  return `<path fill="${t.orb}" d="${body}"/><path fill="${t.orbShade}" d="${shade}${craters}"/>`;
}

function hills(W, base, amplitude, seed, step) {
  let d = `M0 ${HORIZON + 14}`;
  for (let x = 0; x < W; x += step) {
    const h = base + Math.sin(x / 71 + seed) * amplitude + Math.sin(x / 29 + seed * 2.7) * amplitude * 0.4;
    d += `V${HORIZON - Math.round(h / P) * P}H${Math.min(W, x + step)}`;
  }
  return `${d}V${HORIZON + 14}z`;
}

function field(t, weeks, gx, rand) {
  const paths = new Map();
  const add = (fill, d) => paths.set(fill, (paths.get(fill) ?? "") + d);
  const sway = ["", ""];
  weeks.forEach((week, col) => {
    week.days.forEach((day, row) => {
      if (!day) return;
      const x = gx + col * CELL;
      const y = FIELD + row * CELL;
      const L = day.level;
      add(t.grass[L], rect(x, y, TILE, TILE));
      add(t.tuft[L], rect(x, y + TILE - P, TILE, P));
      const blades = [1, 2, 3, 5, 6][L];
      for (let i = 0; i < blades; i++) {
        const bx = x + Math.floor(rand() * 7) * P;
        const by = y + Math.floor(rand() * 5) * P;
        if (L >= 3 && i < 2) sway[(col + row) % 2] += rect(bx, y - P, P, P * 2);
        else add(L === 0 ? t.tuft[0] : t.blade[L], rect(bx, by, P, L > 1 ? P * 2 : P));
      }
      if (L === 4 && rand() > 0.35) {
        add(t.flowers[Math.floor(rand() * 3)], rect(x + P + Math.floor(rand() * 5) * P, y + P + Math.floor(rand() * 4) * P, P, P));
      }
    });
  });
  const ground = [...paths].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join("");
  const tips = sway.map((d, i) => d && `<path class="sway sway${i}" fill="${t.blade[4]}" d="${d}"/>`).join("");
  return ground + tips;
}

/** A stepped cone of light from the hatch down to the ground, plus rings climbing it. */
function beamShape(height) {
  const steps = Math.ceil(height / 8);
  let wide = "";
  let core = "";
  for (let i = 0; i < steps; i++) {
    const half = 14 + Math.round((i / steps) * 9) * P;
    const h = Math.min(8, height - i * 8);
    wide += rect(-half, i * 8, half * 2, h);
    core += rect(-half + 8, i * 8, half * 2 - 16, h);
  }
  return { wide, core };
}

function hudHerd(t, animal, x, y, n, tracks) {
  const rows = LIFE[animal.id];
  // The dark outline that helps on grass would vanish on a dark scoreboard.
  const colors = t.id === "dark" ? { ...animal.colors, K: mix(t.muted, t.ui, 0.3) } : animal.colors;
  let out = "";
  for (let i = 0; i < n; i++) {
    const at = x + i * LIFE_STEP;
    out += `<g opacity="0.28">${sprite(rows, colors, { x: at, y })}</g>`;
    out += `<g class="${tracks[i]}">${sprite(rows, colors, { x: at, y })}</g>`;
  }
  return out;
}

export function renderAbduction({ theme: t, model, options, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const H = FIELD + 7 * CELL + 28;
  const weeks = model.weeks.slice(phone ? -26 : -53);
  const gx = Math.round((W - weeks.length * CELL + 2) / 2 / P) * P;
  const rand = mulberry32(hashString(`${model.login}:${layout}`));
  const animal = { ...ANIMALS[options.animal], id: options.animal };

  const cells = weeks.flatMap((week, col) =>
    week.days.map((day, row) => day && { ...day, col, row }).filter(Boolean));
  const wanted = phone ? Math.min(options.herd, 5) : options.herd;
  let days = pickDays(cells, wanted);
  const barren = days.length === 0;
  // An empty year still deserves a visitor: one animal waits on today's square.
  if (barren) {
    days = [{ ...(cells.at(-1) ?? { date: model.today, count: 0 }), col: Math.floor(weeks.length / 2), row: 3 }];
  }

  // --- the loop -------------------------------------------------------------
  const pace = options.speed;
  const sec = (s) => s / pace;
  const slot = sec(3.1);
  const first = sec(1.5);
  const n = days.length;
  const gone = first + n * slot;
  const land = gone + sec(0.3);
  const duration = land + sec(0.16) * n + sec(2.6);

  const box = { w: ANIMAL_BOX.w * P, h: ANIMAL_BOX.h * P };
  const herd = days.map((day, i) => {
    const cx = clamp(gx + day.col * CELL + TILE / 2, box.w / 2 + 4, W - box.w / 2 - 4);
    const feet = FIELD + day.row * CELL + TILE;
    return { ...day, cx, cy: feet - box.h / 2, feet, arrive: first + i * slot, flip: rand() > 0.5 };
  });
  const star = herd.reduce((best, c) => Math.abs(c.cx - W / 2) < Math.abs(best.cx - W / 2) ? c : best);
  const poster = star.arrive + sec(1.25);
  const tl = new Timeline({ duration, poster });
  const E = 0.01;
  const inOut = "cubic-bezier(.45,0,.2,1)";

  const path = [[0, { x: -90, y: 0 }, inOut]];
  const tilt = [[0, { r: 10 }]];
  herd.forEach((c, i) => {
    const leave = c.arrive + sec(2.2);
    path.push([c.arrive, { x: c.cx, y: 0 }], [leave, { x: c.cx, y: 0 }, inOut]);
    tilt.push([c.arrive - sec(0.35), { r: i === 0 ? 8 : 7 }], [c.arrive - sec(0.1), { r: -6 }], [c.arrive + sec(0.12), { r: 0 }],
      [leave, { r: 0 }], [leave + sec(0.25), { r: 9 }]);
  });
  path.push([gone + sec(0.5), { x: W + 90, y: 0 }]);
  const kPath = tl.track(path);
  const kTilt = tl.track(tilt);

  const lit = [];
  const cows = [];
  const beams = [];
  const popups = [];
  herd.forEach((c, i) => {
    const a = c.arrive;
    const down = land + sec(0.16) * i;
    const kMove = tl.track([
      [0, { x: c.cx, y: c.cy, r: 0, s: 1, o: 1 }],
      [a + sec(0.55), { x: c.cx, y: c.cy, r: 0, s: 1, o: 1 }],
      [a + sec(0.62), { x: c.cx - 2, y: c.cy - 2, r: -5, s: 1, o: 1 }],
      [a + sec(0.72), { x: c.cx + 2, y: c.cy - 4, r: 5, s: 1, o: 1 }],
      [a + sec(1.25), { x: c.cx, y: (c.cy + HATCH_Y) / 2 + 12, r: c.flip ? 16 : -16, s: 0.92, o: 1 }],
      [a + sec(1.85), { x: c.cx, y: HATCH_Y + 4, r: c.flip ? -24 : 24, s: 0.3, o: 1 }],
      [a + sec(1.85) + E, { x: c.cx, y: HATCH_Y, r: 0, s: 0.3, o: 0 }],
      [down, { x: c.cx, y: -40, r: 0, s: 1, o: 0 }],
      [down + E, { x: c.cx, y: -40, r: -9, s: 1, o: 1 }],
      [down + sec(0.7), { x: c.cx + 6, y: -40 + (c.cy + 40) * 0.42, r: 8, s: 1, o: 1 }],
      [down + sec(1.4), { x: c.cx - 3, y: -40 + (c.cy + 40) * 0.84, r: -5, s: 1, o: 1 }],
      [down + sec(1.75), { x: c.cx, y: c.cy, r: 0, s: 1, o: 1 }],
    ]);
    const kChute = tl.track([
      [0, { o: 0 }], [down, { o: 0 }], [down + E, { o: 1 }], [down + sec(1.75), { o: 1 }], [down + sec(1.95), { o: 0 }],
    ]);
    const graze = round(3.2 + rand() * 2.6, 1);
    cows.push({
      feet: c.feet,
      svg: `<g class="${kMove}"><g class="${kChute}">${sprite(CHUTE, { R: t.light1, W: "#ffffff", K: t.id === "dark" ? "#d8dcf5" : "#4a4f66" }, { x: -18, y: -15 - 19 })}</g>` +
        `<g transform="${c.flip ? "scale(-1 1) " : ""}translate(-23 -15)"><use href="#body" x="${ANIMAL_BOX.bodyX * P}"/>` +
        `<use href="#head" class="graze" style="animation-duration:${graze}s;animation-delay:-${round(rand() * graze, 1)}s"/></g></g>`,
    });

    const height = c.feet - HATCH_Y;
    const kBeam = tl.track([
      [0, { o: 0 }], [a + sec(0.12), { o: 0 }], [a + sec(0.2), { o: 1 }], [a + sec(0.26), { o: 0.35 }], [a + sec(0.32), { o: 1 }],
      [a + sec(1.95), { o: 1 }], [a + sec(2.1), { o: 0 }],
    ]);
    const { wide, core } = beamShape(height);
    const rings = [0, 1, 2].map((k) =>
      `<path class="ring" style="animation-delay:-${round(k * 0.4, 1)}s" fill="${t.beam}" d="${rect(-30, height - 4, 60, P)}"/>`).join("");
    const glow = rect(-24, height - 4, 48, 4) + rect(-30, height, 60, 4) + rect(-24, height + 4, 48, P);
    beams.push(
      `<g class="${kBeam}"><g transform="translate(${c.cx} ${HATCH_Y})">` +
      `<path fill="${t.beam}" opacity="${t.id === "dark" ? 0.2 : 0.38}" d="${wide}"/><path fill="${t.beam}" opacity="${t.id === "dark" ? 0.26 : 0.42}" d="${core}"/>` +
      `<g opacity=".55">${rings}</g><path fill="${t.beam}" opacity=".45" d="${glow}"/></g></g>`,
    );

    // What the ship just took: the date and how many contributions that day had.
    const label = c.count > 0 ? dayLabel(c.date) : "NO GRASS";
    const amount = c.count > 0 ? `+${thousands(c.count)}` : "YET";
    const lw = Math.max(textWidth(label), textWidth(amount)) + 16;
    const side = c.cx + 50 + lw > W - 6 ? -1 : 1;
    const lx = side === 1 ? c.cx + 48 : c.cx - 48 - lw;
    const kPop = tl.track([
      [0, { x: 0, y: 6, o: 0 }], [a + sec(0.2), { x: 0, y: 6, o: 0 }], [a + sec(0.4), { x: 0, y: 0, o: 1 }],
      [a + sec(2.1), { x: 0, y: 0, o: 1 }], [a + sec(2.35), { x: 0, y: -6, o: 0 }],
    ]);
    popups.push(
      `<g class="${kPop}"><path fill="${t.ui}" d="${rect(lx, 66, lw, 34)}"/><path fill="${t.uiLine}" d="${rect(lx, 66, lw, P)}${rect(lx, 98, lw, P)}${rect(lx, 66, P, 34)}${rect(lx + lw - P, 66, P, 34)}"/>` +
      pixelText(label, lx + 8, 72, { fill: t.muted }) + pixelText(amount, lx + 8, 85, { fill: t.accent }) + `</g>`,
    );

    const says = animal.says;
    const sw = textWidth(says) + 14;
    const bx = c.cx + (c.cx + 26 + sw > W ? -26 - sw : 26);
    const by = c.cy - 20;
    const lift = (c.cy + HATCH_Y) / 2 + 12 - c.cy;
    // Rides up beside the animal, but on its own track so the text never tilts.
    const kSay = tl.track([
      [0, { x: 0, y: 0, o: 0 }], [a + sec(0.4), { x: 0, y: 0, o: 0 }], [a + sec(0.45), { x: 0, y: 0, o: 1 }],
      [a + sec(0.72), { x: 0, y: -4, o: 1 }], [a + sec(1.25), { x: 0, y: lift, o: 1 }],
      [a + sec(1.5), { x: 0, y: lift * 1.25, o: 1 }], [a + sec(1.6), { x: 0, y: lift * 1.3, o: 0 }],
    ]);
    popups.push(
      `<g class="${kSay}"><path fill="#ffffff" d="${rect(bx, by, sw, 20)}${rect(bx + (bx > c.cx ? -4 : sw), by + 12, 4, 4)}"/>${pixelText(says, bx + 7, by + 5, { fill: "#1a1822" })}</g>`,
    );
    lit.push(tl.track([[0, { o: 0 }], [a + sec(1.85), { o: 0 }], [a + sec(1.9), { o: 1 }], [down + sec(1.7), { o: 1 }], [down + sec(1.75), { o: 0 }]]));
  });
  cows.sort((a, b) => a.feet - b.feet);

  // --- the farm --------------------------------------------------------------
  const { defs, out: skyArt } = sky(t, W, rand);
  const orbX = phone ? 330 : 664;
  const farm = { R: t.barn, r: t.barnShade, W: t.trim, Y: t.window, K: t.roof };
  const silo = { S: t.silo, s: t.siloShade };
  const tree = { T: t.tree, t: t.treeShade, K: t.roof };
  const at = (x, rows, palette, lift = 0) => sprite(rows, palette, { x, y: HORIZON + 6 - rows.length * P - lift });
  const bx = phone ? 34 : 74;
  const trees = (phone ? [8, 190, 212, 408] : [22, 46, 236, 262, 420, 566, 760, 786, 846]).map((x, i) => at(x, TREE, tree, (i % 3) * P)).join("");
  const millX = phone ? 262 : 498;
  const millY = HORIZON + 6 - MILL_TOWER.length * P;
  const mill = sprite(MILL_TOWER, { T: t.siloShade }, { x: millX, y: millY }) +
    MILL_BLADES.map((rows, i) => `<g class="mill${i}">${sprite(rows, { B: t.trim, T: t.barn }, { x: millX - 4, y: millY - 10 })}</g>`).join("");
  let fence = rect(0, HORIZON + 4, W, P) + rect(0, HORIZON + 9, W, P);
  for (let x = 4; x < W; x += 20) fence += rect(x, HORIZON, 4, 14);
  const clouds = (phone ? [[60, 54, 0], [250, 44, 1]] : [[150, 52, 0], [392, 64, 1], [770, 48, 0]])
    .map(([x, y, i]) => `<g class="cloud cloud${i}">${sprite(CLOUD, { C: t.cloud, c: t.cloudShade }, { x, y })}</g>`).join("");

  // --- the scoreboard ----------------------------------------------------------
  const title = pickName(options.title, model.login);
  const score = thousands(model.total);
  const pad = 14;
  let hud = `<rect width="${W}" height="${HUD}" fill="${t.ui}"/><rect y="${HUD - P}" width="${W}" height="${P}" fill="${t.uiLine}"/>`;
  if (phone) {
    const scoreW = textWidth(score) + 8 + textWidth("SCORE");
    hud += nameplate(title, pad, 10, { room: W - pad * 2 - scoreW - 20, fill: t.accent }).svg;
    hud += pixelText(score, W - pad, 10, { fill: t.text, anchor: "end" });
    hud += pixelText("SCORE", W - pad - textWidth(score) - 8, 10, { fill: t.muted, anchor: "end" });
  } else {
    hud += nameplate(title, pad, 10, { room: 300, fill: t.accent }).svg;
    const mid = textWidth("SCORE") + 10 + textWidth(score);
    hud += pixelText("SCORE", W / 2 - mid / 2, 10, { fill: t.muted });
    hud += pixelText(score, W / 2 + mid / 2, 10, { fill: t.text, anchor: "end" });
    const hx = W - pad - n * LIFE_STEP + 4;
    hud += pixelText("TAKEN", hx - 12, 10, { fill: t.muted, anchor: "end" });
    hud += hudHerd(t, animal, hx, 9, n, lit);
  }

  let footer = `<rect y="${FIELD + 7 * CELL + 2}" width="${W}" height="${H - FIELD - 7 * CELL - 2}" fill="${t.ui}"/>`;
  for (const { month, col } of monthTicks(weeks)) {
    footer += pixelText(month, gx + col * CELL, H - 18, { fill: t.muted });
  }

  const summary = barren
    ? `${title}: no public contributions in the last year yet, so the field is bare.`
    : `${title}: ${thousands(model.total)} contributions in the last year. The ${n} busiest days: ` +
      herd.map((c) => `${dayLabel(c.date)} (${c.count})`).join(", ") + ".";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t s" shape-rendering="crispEdges">
<title id="t">${esc(title)}'s contribution graph as a pasture, visited by a UFO</title><desc id="s">${esc(summary)}</desc>
<defs>${defs}<g id="body">${sprite(animal.body, animal.colors)}</g><g id="head">${sprite(animal.head, animal.colors)}</g></defs>
<style>
@keyframes tw{0%,100%{opacity:.25}50%{opacity:1}}@keyframes graze{0%,42%{transform:translateY(0)}46%,92%{transform:translateY(8px)}96%,100%{transform:translateY(0)}}
@keyframes sway{0%,49%{transform:translateX(0)}50%,100%{transform:translateX(2px)}}@keyframes flip{0%,49%{opacity:1}50%,100%{opacity:0}}
@keyframes ring{from{transform:translateY(0);opacity:1}to{transform:translateY(-70px);opacity:0}}@keyframes bob{0%,49%{transform:translateY(0)}50%,100%{transform:translateY(-2px)}}
@keyframes drift{from{transform:translateX(-14px)}to{transform:translateX(26px)}}
.tw{opacity:.7;animation:tw 4s ease-in-out infinite}.tw1{animation-duration:5.5s;animation-delay:-2s}.tw2{animation-duration:3.1s;animation-delay:-1s}
.graze{animation:graze 4s linear infinite}.sway{animation:sway 1.6s linear infinite}.sway1{animation-delay:-.8s}
.mill0{animation:flip .8s linear infinite}.mill1{opacity:0;animation:flip .8s linear -.4s infinite}
.l1{animation:flip .5s linear infinite}.l2{animation:flip .5s linear -.25s infinite}
.ring{animation:ring 1.2s linear infinite}.bob{animation:bob 1s linear infinite}.cloud{animation:drift 40s ease-in-out infinite alternate}.cloud1{animation-duration:55s}
${tl.css()}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<rect width="${W}" height="${H}" fill="${t.soil}"/>
${skyArt}${orb(t, orbX, phone ? 66 : 74, 26)}${clouds}
<path fill="${t.hillFar}" d="${hills(W, 26, 12, 1.3, 8)}"/><path fill="${t.hillNear}" d="${hills(W, 8, 6, 4.1, 6)}"/>
${trees}${at(bx + 50, SILO, silo)}${at(bx, BARN, farm)}${mill}
<rect y="${HORIZON + 6}" width="${W}" height="${FIELD - HORIZON}" fill="${mix(t.hillNear, t.soil, 0.55)}"/><path fill="${t.fence}" d="${fence}"/>
${field(t, weeks, gx, rand)}
${beams.join("")}
${cows.map((c) => c.svg).join("")}
<g class="${kPath}"><g transform="translate(0 ${UFO_Y})"><g class="${kTilt}"><g class="bob">${ufoArt(t)}</g></g></g></g>
${popups.join("")}
${footer}${hud}
<path fill="${t.uiLine}" d="${rect(0, 0, W, P)}${rect(0, H - P, W, P)}${rect(0, 0, P, H)}${rect(W - P, 0, P, H)}"/>
</svg>`;
}

function ufoArt(t) {
  const colors = {
    C: t.glassEdge, G: t.glass, W: "#ffffff", A: t.alien, E: "#10131f", H: t.hullLight, M: t.hull, D: t.hullShade,
    K: mix(t.hullShade, "#000000", 0.45), L: t.beam, 1: mix(t.light1, "#000000", 0.35), 2: mix(t.light2, "#000000", 0.35),
  };
  const only = (ch) => UFO.map((row) => row.replace(new RegExp(`[^${ch}]`, "g"), "."));
  const at = { x: -42, y: -20 };
  return sprite(UFO, colors, at) +
    `<g class="l1">${sprite(only("1"), { 1: t.light1 }, at)}</g><g class="l2">${sprite(only("2"), { 2: t.light2 }, at)}</g>`;
}
