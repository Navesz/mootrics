import { CELL, RULES, TILE, climb, percent } from "./src/game.js";
import { textPath, textWidth } from "./src/pixel.js";
import { ANIMALS, ANIMAL_BOX, BARN, CHUTE, CLOUD, DOG, MILL_BLADES, MILL_TOWER, SILO, TREE, UFO } from "./src/sprites.js";
import { clamp, lerp, mix, monthTicks, mulberry32, thousands } from "./src/util.js";

/**
 * Draws a round of the game with the pasture's own sprites, colours and letters. Everything is
 * measured in the units the pasture is drawn in; one square of the pixel art is two of them.
 */
const PX = 2;
export const HUD = 30;
const MONTHS = 24;
export const FIELD = 7 * CELL;
/** How far the glass of the ship is above the hatch, and room for all of it below a bar with two lines to say. */
const DOME = 34;
const SHIP = 72;
const FRAME = HUD + SHIP + FIELD + MONTHS;
/** A short screen gets less sky: a little less to keep its size, and as little as this before a cow gets too small to touch. */
const EASY_SKY = 170;
const LOW_SKY = 80;
/** From one line of the bar to the next. */
const LINE = 14;
/** Past the ends of the year, so half a ship still fits there. */
const MARGIN = 44;

export const canvasOf = (width, height) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.ceil(width)), height: Math.max(1, Math.ceil(height)) });
/** A sprite at one pixel per letter, to be drawn as large as needed without smoothing. */
function stamp(rows, colors) {
  const canvas = canvasOf(Math.max(...rows.map((r) => r.length)), rows.length);
  const pen = canvas.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) { pen.fillStyle = colors[ch]; pen.fillRect(x, y, 1, 1); } }));
  return canvas;
}
/** What the animal on the best days of the year is dyed in, letter by letter. */
const GOLD = { W: "#ffd84d", B: "#c08a1c", S: "#dba936", D: "#a86f12" };
export const ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
/** How far through its leap the dog is. Its teeth close on the way up, and it still has to come down with what it won. */
export const jumpOf = (dog) => clamp(dog.mood === "leap" ? (dog.t - RULES.crouch) / RULES.air : dog.mood === "proud" ? 0.3 + dog.t / RULES.air : 0, 0, 1);

/** An animal standing, and the same one with its legs in the air, two ways. */
function posesOf(animal, colors = animal.colors) {
  const pose = (kick, dip) => {
    const w = ANIMAL_BOX.w;
    const rows = Array.from({ length: ANIMAL_BOX.h + 4 }, () => Array(w + 2).fill("."));
    const put = (part, x0, y0, shift = () => 0) => part.forEach((row, y) => [...row].forEach((ch, x) => {
      const at = x + x0 + 1 + shift(y, x);
      if (ch !== "." && at >= 0 && at < w + 2) rows[y + y0][at] = ch;
    }));
    // Front legs one way, hind legs the other.
    put(animal.body, ANIMAL_BOX.bodyX, 0, (y, x) => (y > 11 ? (x < 9 ? kick : -kick) : 0));
    put(animal.head, 0, dip);
    return stamp(rows.map((r) => r.join("")), colors);
  };
  return { stand: pose(0, 0), graze: pose(0, 4), kick: [pose(1, 0), pose(-1, 0)] };
}

export class Scene {
  /** What this place calls things. */
  voice = {
    place: "farm", guard: "the dog", many: "in one beam", prize: "The best of the year", woof: DOG.says,
    bite: ["The dog won that one. Fly off, it is slower than you", "The dog won that one\nFly off, it is slower"],
  };

  /** `calm` is for people who ask for less motion: nothing shakes, blinks or drifts. */
  constructor(canvas, { theme, animal, model, field, calm = false }) {
    Object.assign(this, { canvas, t: theme, model, field, calm, animalId: animal, rand: mulberry32(5) });
    this.pen = canvas.getContext("2d");
    this.letters = new Map();
    /** From the hatch down to the field. A photograph has less sky. */
    this.rise = RULES.sky;
    this.wake();
  }

  /** Everything that is drawn once and used all round long. */
  wake() {
    const { t: theme, calm } = this;
    this.animal = ANIMALS[this.animalId];
    this.poses = posesOf(this.animal);
    this.prize = posesOf(this.animal, { ...this.animal.colors, ...GOLD });
    this.dog = { run: DOG.run.map((r) => stamp(r, DOG.colors)), crouch: stamp(DOG.crouch, DOG.colors), leap: stamp(DOG.leap, DOG.colors), sit: stamp(DOG.sit, DOG.colors) };
    this.chute = stamp(CHUTE, { R: theme.light1, W: "#ffffff", K: theme.id === "dark" ? "#d8dcf5" : "#4a4f66" });
    this.ufo = [0, 1].map((beat) => stamp(UFO, {
      C: theme.glassEdge, G: theme.glass, W: "#ffffff", A: theme.alien, E: "#10131f", H: theme.hullLight, M: theme.hull, D: theme.hullShade,
      K: mix(theme.hullShade, "#000000", 0.45), L: theme.beam,
      1: beat && !calm ? mix(theme.light1, "#000000", 0.35) : theme.light1, 2: beat || calm ? theme.light2 : mix(theme.light2, "#000000", 0.35),
    }));
    this.reset();
  }

  /** Forgets everything a round left behind. */
  reset() {
    Object.assign(this, {
      cam: null, bits: [], notes: [], bubble: null, bark: null, news: null, shown: 0, bump: 0, squash: 0, lean: 0, shake: 0, wear: new Map(), landed: null, finale: 0,
    });
    this.paintField();
  }

  // --- size -------------------------------------------------------------------------------
  /**
   * Fits the view to `width` by `height` CSS pixels. A square of the art is always a whole number of
   * screen pixels. Where the whole year fits it is all on screen. Anywhere else the view follows the
   * ship, and where there is room below, the year is there in small.
   */
  resize(width, height, ratio = 1) {
    const tall = height > width * 1.1;
    const squares = (fit) => Math.floor(fit * PX * ratio);
    const fits = tall ? Math.min(height / 520, width / 236) : Math.min(height / (FRAME + EASY_SKY), width / 800);
    // Never smaller than one to one, as long as a lower sky makes room for that.
    const least = Math.min(Math.ceil(PX * ratio), squares(height / (FRAME + LOW_SKY)));
    const square = Math.max(1, least, squares(fits));
    this.scale = square / PX;
    this.css = this.scale / ratio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.W = this.canvas.width / this.scale;
    this.H = this.canvas.height / this.scale;
    this.rise = clamp(Math.floor((this.H - FRAME) / PX) * PX, LOW_SKY, RULES.sky);
    const spare = this.H - FRAME - this.rise;
    this.whole = this.W >= this.field.width + MARGIN;
    this.map = this.whole ? null : { cell: Math.max(PX, Math.floor((this.W - 16) / 53 / PX) * PX) };
    /** What lies below the months: the year in small, and a place to rest a thumb. */
    this.below = this.map ? clamp(spare * 0.72, 0, 170) : 0;
    if (this.map && this.below < 7 * this.map.cell + 16) Object.assign(this, { map: null, below: 0 });
    this.ground = Math.round((this.H - MONTHS - this.below - FIELD) / PX) * PX;
    this.hatch = this.ground - this.rise;
    if (this.map) Object.assign(this.map, { x: Math.round((this.W - 53 * this.map.cell) / 2), y: this.ground + FIELD + MONTHS + 8 });
    this.cam = null;
    this.paintSky();
    this.paintLand();
  }

  /** How far on the screen something moves for every unit it is lifted. One, unless the sky is lower than the one in the rules. */
  lift(row) { return (climb(row) - RULES.sky + this.rise) / climb(row); }

  /** Where the left edge of the view stands in the year. */
  follow(round, dt) {
    const { width } = this.field;
    if (this.whole) { this.cam = -(this.W - width) / 2; return; }
    const { ship } = round;
    const [first, last] = [-MARGIN, width + MARGIN - this.W];
    // Once it is over the view strolls along the year, so nobody misses them coming back.
    const stroll = this.finale > 1.2 && !this.calm;
    const goal = stroll ? lerp(first, last, 0.5 - 0.5 * Math.cos((this.finale - 1.2) * 0.35)) : clamp(ship.x + ship.v * 0.22 - this.W / 2, first, last);
    this.cam = this.cam === null ? goal : this.cam + (goal - this.cam) * (1 - Math.exp(-(stroll ? 1.6 : 5.5) * dt));
  }

  /** A place on the screen, in CSS pixels, as a place in the year. `strip` says it is on the small year. */
  locate(x, y) {
    const [ux, uy] = [x / this.css, y / this.css];
    const strip = Boolean(this.map) && uy > this.map.y - 10;
    return { strip, x: strip ? ((ux - this.map.x) / this.map.cell) * CELL : ux + (this.cam ?? 0) };
  }

  // --- the parts that hold still, painted once ------------------------------------------------
  paintSky() {
    const { t } = this;
    const [w, h] = [Math.ceil(this.W / PX), Math.ceil(this.ground / PX)];
    this.sky = canvasOf(w, h);
    const pen = this.sky.getContext("2d");
    const top = HUD / PX;
    const band = Math.ceil((h - 7 - top) / t.sky.length);
    t.sky.forEach((color, i) => {
      pen.fillStyle = color;
      pen.fillRect(0, i ? top + i * band : 0, w, h);
      if (!i || color === t.sky[i - 1]) return;
      pen.fillStyle = t.sky[i - 1];
      for (let y = 0; y < 2; y++) for (let x = y; x < w; x += 2) pen.fillRect(x, top + i * band + y, 1, 1);
    });
    const rand = mulberry32(11);
    this.stars = t.id === "dark" ? Array.from({ length: Math.round((w * h) / 620) }, () => ({ x: Math.floor(rand() * w) * PX, y: HUD + Math.floor(rand() ** 1.4 * (h - top - 16)) * PX, beat: rand() * 6 })) : [];
    // The moon, or the sun.
    const r = 13;
    // Low enough for all of it to show under what the bar says before a round. A photograph has no words there.
    const [cx, cy] = [Math.round(w * (this.whole ? 0.76 : 0.78)), top + Math.round(Math.max(this.photo ? 20 : 38, (h - top) * 0.2))];
    for (let y = -r; y < r; y++) {
      const half = Math.floor(Math.sqrt(r * r - (y + 0.5) ** 2));
      pen.fillStyle = t.orb;
      pen.fillRect(cx - half, cy + y, half * 2, 1);
      const cut = Math.floor(half * 0.42);
      pen.fillStyle = t.orbShade;
      if (cut > 0 && y > -r * 0.55) pen.fillRect(cx + half - cut, cy + y, cut, 1);
    }
    if (t.id === "dark") for (const [x, y, a, b] of [[-6, -4, 4, 3], [-1, 2, 3, 2], [-7, 4, 2, 2]]) pen.fillRect(cx + x, cy + y, a, b);
    this.cloud = stamp(CLOUD, { C: t.cloud, c: t.cloudShade });
  }

  /** Hills, trees and the farm, wide enough to slide under the view. */
  paintLand() {
    const { t } = this;
    const span = Math.max(this.W, this.field.width + MARGIN * 2);
    const ridge = (color, base, amplitude, seed, step, w) => {
      const canvas = canvasOf(w / PX, 60);
      const pen = canvas.getContext("2d");
      pen.fillStyle = color;
      for (let x = 0; x < w; x += step) {
        const h = base + Math.sin(x / 71 + seed) * amplitude + Math.sin(x / 29 + seed * 2.7) * amplitude * 0.4;
        pen.fillRect(x / PX, 60 - Math.round((h + 20) / PX), step / PX, 60);
      }
      return canvas;
    };
    this.hills = [ridge(t.hillFar, 34, 14, 1.3, 8, span), ridge(t.hillNear, 8, 6, 4.1, 6, span)];
    this.land = canvasOf(span / PX, 40);
    const pen = this.land.getContext("2d");
    const at = (x, rows, colors) => pen.drawImage(stamp(rows, colors), Math.round(x / PX), 40 - rows.length);
    const shift = (span - this.field.width) / 2;
    [-60, -26, 30, 54, 236, 262, 420, 566, 760, 786, 846, 880, 912].forEach((x) => at(x + shift, TREE, { T: t.tree, t: t.treeShade, K: t.roof }));
    at(134 + shift, SILO, { S: t.silo, s: t.siloShade });
    at(84 + shift, BARN, { R: t.barn, r: t.barnShade, W: t.trim, Y: t.window, K: t.roof });
    at(498 + shift, MILL_TOWER, { T: t.siloShade });
    this.blades = MILL_BLADES.map((rows) => stamp(rows, { B: t.trim, T: t.barn }));
  }

  /** The year itself, one square of canvas to one square of art. The game rubs days out of it. */
  paintField() {
    const { field } = this;
    this.turf = canvasOf(field.width / PX, FIELD / PX + 2);
    this.taken = new Set();
    for (const cell of field.cells) this.paintDay(cell, cell.level);
  }

  /** A day with some of its grass, always with the same blades in the same places. */
  paintDay(cell, level) {
    const { t } = this;
    const pen = this.turf.getContext("2d");
    const [x, y] = [(cell.col * CELL) / PX, (cell.row * CELL) / PX + 2];
    const rand = mulberry32(cell.col * 7 + cell.row + 5);
    pen.clearRect(x, y - 1, 8, 8);
    pen.fillStyle = t.grass[level];
    pen.fillRect(x, y, 7, 7);
    pen.fillStyle = t.tuft[level];
    pen.fillRect(x, y + 6, 7, 1);
    for (let i = 0; i < [1, 2, 3, 5, 6][level]; i++) {
      const [bx, by] = [Math.floor(rand() * 7), Math.floor(rand() * 5)];
      pen.fillStyle = level === 0 ? t.tuft[0] : t.blade[level];
      if (level >= 3 && i < 2) pen.fillRect(x + bx, y - 1, 1, 2);
      else pen.fillRect(x + bx, y + by, 1, level > 1 ? 2 : 1);
    }
    if (level === 4 && rand() > 0.35) {
      pen.fillStyle = t.flowers[Math.floor(rand() * 3)];
      pen.fillRect(x + 1 + Math.floor(rand() * 5), y + 1 + Math.floor(rand() * 4), 1, 1);
    }
  }

  /** What is left of a day once some of the animals that graze it are gone. */
  levelOf(cell) {
    const left = cell.owners.filter((i) => !this.taken.has(i)).length;
    return cell.owners.length ? Math.ceil((cell.level * left) / cell.owners.length) : cell.level;
  }

  // --- what just happened -----------------------------------------------------------------------
  /** Says something in the bar, under `lead` when there is one. Given more than one wording, the first that fits is the one people see. */
  tell(words, { for: time = 1.8, loud = false, lead = [] } = {}) { this.news = { words: [words].flat(), lead: [lead].flat(), left: time, age: 0, loud }; }
  /** The news line by line, never so many that they cover the ship. When not even the last wording fits, it is cut. */
  lines() {
    const room = this.W - 8;
    const most = Math.max(2, Math.floor((this.hatch - DOME - HUD - 6) / LINE));
    const pick = (wordings, rows) => {
      const all = wordings.map((w) => w.split("\n"));
      return all.find((lines) => lines.length <= rows && lines.every((line) => this.wide(line) <= room)) ?? (all.at(-1) ?? []).slice(-rows).map((line) => this.clip(line, room));
    };
    const lead = pick(this.news.lead, most - 1);
    return [...lead.map((text) => ({ text, lead: true })), ...pick(this.news.words, most - lead.length).map((text) => ({ text }))];
  }

  hear(round) {
    const { herd } = round;
    for (const e of round.events) {
      const a = e.animal;
      if (e.type === "catch") {
        if (this.animal.says) this.bubble = { a, text: this.animal.says, age: 0 };
        this.dust(a.x, a.row, 5);
        const many = herd.filter((h) => h.state === "up").length;
        if (many > 3) this.tell(`${many} ${this.voice.many}`);
      }
      if (e.type === "taken") {
        const i = herd.indexOf(a);
        this.taken.add(i);
        this.squash = 1;
        // Several at once add up to one number.
        const last = this.notes.at(-1);
        if (last && last.age < 0.45) Object.assign(last, { sum: last.sum + a.count, age: Math.min(last.age, 0.12), gold: last.gold || a.prize });
        else this.notes = [{ sum: a.count, x: round.ship.x, age: 0, gold: a.prize }];
        for (const cell of this.field.herd[i].days) {
          const wait = Math.hypot(cell.col - this.field.herd[i].col, cell.row - this.field.herd[i].row) * 0.03;
          this.wear.set(cell, this.calm ? 0 : wait);
        }
        if (a.prize) this.tell(this.voice.prize, { loud: true });
      }
      if (e.type === "land") { this.dust(a.x, a.row, 8); a.stun = 1; }
      if (e.type === "leap") this.bark = { age: 0 };
      if (e.type === "bite") { this.shake = 1; this.tell(this.voice.bite, { for: 2.4, loud: true }); this.dust(round.dog.x, round.dog.row, 10); }
      if (e.type === "drop" && e.why === "swung out") this.tell("Too much swing");
      if (e.type === "close") this.dust(round.dog.x, round.dog.row, 4);
      if (e.type === "go") { this.news = null; this.bark = { age: 0 }; }
      if (e.type === "hurry") this.tell("Last 10 seconds", { for: 2.4, loud: true });
      if (e.type === "time" || e.type === "over") this.tell(percent(round) === 100 ? "Nothing left" : "Time", { for: 3 });
    }
  }

  dust(x, row, n) {
    if (this.calm) return;
    const { t } = this;
    for (let i = 0; i < n; i++) {
      this.bits.push({ x: x + (this.rand() - 0.5) * 26, y: row * CELL + TILE - 2, u: (this.rand() - 0.5) * 90, v: -30 - this.rand() * 80, age: 0, life: 0.35 + this.rand() * 0.25, color: i % 2 ? t.blade[2] : t.tuft[1] });
    }
  }

  /** Moves everything that is only for show. `dt` is in seconds of the screen, not of the round. */
  update(round, dt) {
    const { ship } = round;
    this.follow(round, dt);
    this.age = (this.age ?? 0) + dt;
    this.shown = round.taken - this.shown < 1 ? round.taken : this.shown + (round.taken - this.shown) * (1 - Math.exp(-9 * dt));
    if (round.taken - this.shown > 0.5) this.bump = 1;
    this.bump = Math.max(0, this.bump - dt * 5);
    this.squash = Math.max(0, this.squash - dt * 5);
    this.shake = Math.max(0, this.shake - dt * 3.2);
    // The ship leans into where it is going and rights itself when it gets there.
    const lean = clamp(ship.v / RULES.speed, -1, 1) * (this.calm ? 5 : 13);
    this.lean += (lean - this.lean) * (1 - Math.exp(-12 * dt));
    for (const list of [this.bits, this.notes]) for (const b of list) b.age += dt;
    for (const b of this.bits) {
      if (b.home) continue;
      b.x += b.u * dt; b.y += b.v * dt; b.v += 420 * dt;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    this.notes = this.notes.filter((n) => n.age < 0.9);
    for (const key of ["bubble", "bark"]) if (this[key]) { this[key].age += dt; if (this[key].age > 0.75) this[key] = null; }
    if (this.news) { this.news.age += dt; this.news.left -= dt; if (this.news.left <= 0) this.news = null; }
    for (const a of round.herd) if (a.stun) a.stun = Math.max(0, a.stun - dt * 2.5);

    // The days of an animal that was taken come loose one after the other and fly after it.
    for (const [cell, wait] of this.wear) {
      if (wait > 0) { this.wear.set(cell, wait - dt); continue; }
      this.wear.delete(cell);
      this.paintDay(cell, this.levelOf(cell));
      if (!this.calm) this.bits.push({ home: { x: cell.col * CELL + 7, y: cell.row * CELL + 7 }, age: 0, life: 0.42, color: this.t.grass[Math.max(1, cell.level)] });
    }
    if (round.phase === "over") this.comeBack(round, dt);
  }

  /** They all come back by parachute, and the grass with them. */
  comeBack(round, dt) {
    this.finale += dt;
    this.landed ??= new Map();
    round.herd.forEach((a, i) => {
      if (a.state !== "gone" || this.landed.get(i) === 1) return;
      const k = this.calm ? (this.finale > 2.5 ? 1 : 0) : clamp((this.finale - 1.6 - (i % 11) * 0.22 - i * 0.02) / 2.6, 0, 1);
      this.landed.set(i, k);
      if (k < 1) return;
      this.taken.delete(i);
      for (const cell of this.field.herd[i].days) this.paintDay(cell, this.levelOf(cell));
      this.dust(this.field.herd[i].col * CELL + 7, a.row, 3);
    });
  }

  /** A still of how a round ended, in the shape of the pasture's own picture: what was taken is bare, and one more is on its way. */
  photograph(round) {
    this.photo = true;
    this.rise = 96;
    this.canvas.width = 2200;
    this.canvas.height = 760;
    Object.assign(this, { scale: 2.5, css: 2.5, W: 880, H: 304, whole: true, map: null, below: 0, ground: 304 - MONTHS - FIELD });
    this.hatch = this.ground - this.rise;
    this.paintSky();
    this.paintLand();
    round.herd.forEach((a, i) => { if (a.state === "gone") this.taken.add(i); });
    for (const cell of this.field.cells) this.paintDay(cell, this.levelOf(cell));
    const gone = round.herd.filter((a) => a.state === "gone").sort((a, b) => b.count - a.count);
    const middle = this.field.width / 2;
    const star = gone.slice(0, 6).sort((a, b) => Math.abs(a.x - middle) - Math.abs(b.x - middle))[0];
    const x = star?.x ?? middle;
    const herd = round.herd.map((a) => (a === star ? { ...a, state: "up", x: x + 5, u: 40, t: 0.4, alt: (40 + a.row * CELL) / this.lift(a.row) } : a.state === "gone" ? a : { ...a, state: "graze", alt: 0 }));
    const still = {
      ...round, herd, phase: "play", time: RULES.seconds,
      ship: { x, v: 0, power: star ? 1 : 0, jam: 0 }, dog: { x: x - 50, row: star?.row ?? 3, v: 60, mood: "run", t: 0 },
    };
    this.shown = round.taken;
    this.follow(still, 0);
    if (star && this.animal.says) this.bubble = { a: herd[round.herd.indexOf(star)], text: this.animal.says, age: 0 };
    this.draw(still, 0);
  }

  // --- drawing --------------------------------------------------------------------------------------
  wide(text, px = PX) { return textWidth(text.toUpperCase(), px); }
  /** Letters from the pasture's own font, kept as shapes so each text is only traced once. */
  write(text, x, y, { px = PX, fill = this.t.text, anchor = "start" } = {}) {
    const key = `${px} ${text}`;
    if (!this.letters.has(key)) {
      if (this.letters.size > 400) this.letters.clear();
      this.letters.set(key, new Path2D(textPath(text, 0, 0, { px })));
    }
    const width = this.wide(text, px);
    const { pen } = this;
    pen.save();
    pen.translate(Math.round(anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x), Math.round(y));
    pen.fillStyle = fill;
    pen.fill(this.letters.get(key));
    pen.restore();
    return width;
  }

  /** As much of a text as there is room for. */
  clip(text, room) {
    let n = text.length;
    while (n > 1 && this.wide(n < text.length ? `${text.slice(0, n)}\u2026` : text) > room) n--;
    return n < text.length ? `${text.slice(0, n)}\u2026` : text;
  }

  put(image, x, y, w = image.width * PX, h = image.height * PX) { this.pen.drawImage(image, x, y, w, h); }
  box(color, x, y, w, h, alpha = 1) { const { pen } = this; pen.globalAlpha = alpha; pen.fillStyle = color; pen.fillRect(x, y, w, h); pen.globalAlpha = 1; }
  snap(n) { return Math.round(n * this.scale) / this.scale; }

  draw(round, now) {
    const { pen, t, W, H, scale, ground } = this;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.imageSmoothingEnabled = false;
    pen.globalAlpha = 1;
    this.box(t.ui, 0, 0, W, H);
    pen.save();
    if (this.shake > 0 && !this.calm) pen.translate(this.snap(Math.sin(now * 70) * 3 * this.shake), this.snap(Math.cos(now * 57) * 2 * this.shake));
    this.drawSky(round, now);
    pen.translate(-this.snap(this.cam), 0);
    this.drawLand(now);
    this.drawRound(round, now);
    pen.restore();
    this.drawBelow(round, now);
    this.drawTop(round, now);
  }

  drawSky(round, now) {
    const { t, W, ground } = this;
    this.put(this.sky, 0, 0);
    for (const s of this.stars) this.box(t.star, s.x, s.y, PX, PX, this.calm ? 0.7 : 0.62 + 0.38 * Math.sin(now * 1.4 + s.beat));
    [[0.12, 0.16, 3], [0.55, 0.3, 2], [0.9, 0.1, 4]].forEach(([x, y, speed]) => {
      const span = W + 80;
      const at = (x * span + (this.calm ? 0 : now * speed)) % span - 40;
      this.put(this.cloud, this.snap(at), HUD + 8 + Math.round(y * (this.hatch - HUD)));
    });
    // Day breaks over the last ten seconds, or evening falls.
    const dawn = round.phase === "ready" ? 0 : clamp(1 - round.time / RULES.hurry, 0, 1);
    if (dawn > 0) {
      const glow = t.id === "dark" ? t.accent2 : t.light1;
      for (let i = 0; i < 5; i++) this.box(glow, 0, ground - 20 - i * 26, W, 26, dawn * (0.2 - i * 0.036));
    }
  }

  drawLand(now) {
    const { t, W, ground, field } = this;
    const span = this.land.width * PX;
    const left = -(span - field.width) / 2;
    const slide = (share) => this.snap((this.cam + (this.W - field.width) / 2) * share);
    this.put(this.hills[0], left + slide(0.35), ground - 120 + 2);
    this.put(this.hills[1], left + slide(0.12), ground - 120 + 2);
    this.put(this.land, left, ground - 6 - 80);
    const beat = this.calm ? 0 : Math.floor(now * 2.5) % 2;
    this.put(this.blades[beat], 494, ground - 6 - MILL_TOWER.length * PX - 10);
    const [x0, x1] = [Math.floor(this.cam / 20) * 20 - 20, this.cam + W + 20];
    this.box(mix(t.hillNear, t.soil, 0.55), x0, ground - 6, x1 - x0, 8);
    this.box(t.soil, x0, ground, x1 - x0, FIELD + 4);
    this.box(t.fence, x0, ground - 8, x1 - x0, PX);
    this.box(t.fence, x0, ground - 3, x1 - x0, PX);
    for (let x = x0 + 4; x < x1; x += 20) this.box(t.fence, x, ground - 12, 4, 14);
    this.put(this.turf, 0, ground - 2 * PX);
  }

  /** The column of light. It is `power` of the way down, wider at the foot and lit from inside. */
  drawBeam(round, now) {
    const { t, hatch } = this;
    const { ship } = round;
    if (ship.power <= 0) return;
    const full = this.rise + FIELD;
    const deep = full * ease(ship.power);
    const x = this.snap(ship.x);
    const dim = t.id === "dark" ? 1 : 1.7;
    const steps = Math.ceil(deep / 8);
    for (let i = 0; i < steps; i++) {
      const half = 14 + Math.round((i / full * 8) * 6) * PX;
      const h = Math.min(8, deep - i * 8);
      this.box(t.beam, x - half, hatch + i * 8, half * 2, h, 0.17 * dim);
      this.box(t.beam, x - half + 8, hatch + i * 8, half * 2 - 16, h, 0.2 * dim);
    }
    for (let i = 0; i < 4 && !this.calm; i++) {
      const k = (now * 0.9 + i / 4) % 1;
      const y = deep * (1 - k);
      const half = 14 + (y / full) * 12;
      this.box(t.beam, x - half, hatch + this.snap(y), half * 2, PX, 0.55 * k * ship.power);
    }
  }

  drawAnimal(a, now, round) {
    const { pen, ground } = this;
    const set = a.prize ? this.prize : this.poses;
    const air = a.state === "up" || a.state === "fall";
    const high = a.alt * this.lift(a.row);
    const feet = ground + a.row * CELL + TILE - high;
    const near = Math.abs(a.x - round.ship.x) < RULES.hold;
    const graze = !air && !near && !this.calm && ((now * 0.28 + a.beat) % 1) > 0.5;
    const image = air && !this.calm ? set.kick[Math.floor(now * 9 + a.beat * 2) % 2] : graze ? set.graze : set.stand;
    pen.save();
    // Swallowed by the hatch: the last stretch of the way up makes it small.
    const top = climb(a.row) - RULES.sky + this.rise;
    const s = a.state === "up" ? lerp(1, 0.32, clamp((high - top + 62) / 62, 0, 1) ** 1.4) : 1;
    const wobble = this.calm ? 0 : Math.sin(a.t * 7 + a.beat * 6) * 0.12;
    const turn = air ? clamp((a.x - round.ship.x) * -0.022 + a.u * 0.0032, -0.9, 0.9) + wobble * (a.state === "up" ? 1 : 2.5) : 0;
    const settle = a.stun ? 1 - 0.22 * Math.sin(a.stun * Math.PI) : 1;
    pen.translate(this.snap(a.x), this.snap(feet - 15 * settle));
    pen.rotate(turn);
    pen.scale(a.flip ? -s : s, s * settle);
    pen.drawImage(image, -25, -15, image.width * PX, image.height * PX);
    pen.restore();
  }

  drawDog(round, now) {
    const { dog } = round;
    const { pen, ground } = this;
    const speed = Math.abs(dog.v);
    let image = this.dog.sit;
    let lift = 0;
    const jump = jumpOf(dog);
    if (jump > 0 && jump < 1) {
      image = this.dog.leap;
      lift = Math.sin(jump * Math.PI) * (RULES.reach - 12) * this.lift(dog.row);
    } else if (dog.mood === "leap") image = this.dog.crouch;
    else if (dog.mood === "run" && speed > 8) image = this.dog.run[Math.floor(now * (4 + speed / 14)) % 2];
    const left = dog.mood === "leap" || (jump > 0 && jump < 1) ? round.ship.x < dog.x : speed > 8 ? dog.v < 0 : round.ship.x < dog.x;
    pen.save();
    pen.translate(this.snap(dog.x), this.snap(ground + dog.row * CELL + TILE - lift));
    this.box("#000000", -16, -2, 32, 4, lift ? 0 : 0.22);
    pen.scale(left ? 1 : -1, 1);
    pen.drawImage(image, -19, -image.height * PX, image.width * PX, image.height * PX);
    pen.restore();
  }

  drawShip(round, now) {
    const { pen, t, hatch } = this;
    const { ship } = round;
    const bob = this.calm ? 0 : Math.round(Math.sin(now * 3)) * 1;
    const jam = ship.jam > 0 && !this.calm ? Math.sin(now * 60) * 2.4 * ship.jam : 0;
    pen.save();
    pen.translate(this.snap(ship.x + jam), this.snap(hatch - 14 + bob - (this.finale > 0.5 ? (this.finale - 0.5) ** 2 * 260 : 0)));
    pen.rotate(((this.lean + jam) * Math.PI) / 180);
    const k = Math.sin(this.squash * Math.PI) * 0.12;
    pen.scale(1 + k, 1 - k);
    pen.drawImage(this.ufo[Math.floor(now * 4) % 2], -42, -20, 84, 34);
    if (ship.jam > 0) this.box(t.hullShade, -12, 12, 24, 2);
    pen.restore();
  }

  drawRound(round, now) {
    const { t, ground, hatch } = this;
    const { ship, dog } = round;
    // Where the beam would land, so aiming needs no guessing.
    if (ship.power < 1 && round.phase !== "over") {
      for (const side of [-1, 1]) this.box(t.beam, this.snap(ship.x) + side * RULES.hold - (side > 0 ? 6 : 0), ground + FIELD - 2, 6, PX, 0.9);
      this.box(t.beam, this.snap(ship.x) - RULES.hold, ground, RULES.hold * 2, FIELD - 2, (t.id === "dark" ? 0.09 : 0.2) * (1 - ship.power));
    }
    const low = round.herd.filter((a) => a.state === "graze").sort((a, b) => a.row - b.row);
    const dogRow = dog.row + 0.1;
    low.filter((a) => a.row <= dogRow).forEach((a) => this.drawAnimal(a, now, round));
    this.drawBeam(round, now);
    if (dog.mood !== "leap") this.drawDog(round, now);
    low.filter((a) => a.row > dogRow).forEach((a) => this.drawAnimal(a, now, round));
    if (dog.mood === "leap") this.drawDog(round, now);
    round.herd.filter((a) => a.state === "up" || a.state === "fall").forEach((a) => this.drawAnimal(a, now, round));
    if (this.hint && round.phase === "ready") this.drawHint(round, now);
    this.drawReturn(round, now);
    this.drawShip(round, now);
    for (const b of this.bits) {
      if (!b.home) { this.box(b.color, this.snap(b.x), this.snap(ground + b.y), PX, PX, 1 - (b.age / b.life) ** 2); continue; }
      const k = (b.age / b.life) ** 2;
      const size = lerp(8, 2, k);
      this.box(b.color, this.snap(lerp(b.home.x, ship.x, k) - size / 2), this.snap(lerp(ground + b.home.y, hatch, k) - Math.sin(k * Math.PI) * 18), size, size);
    }
    this.drawWords(round, now);
  }

  /** Where a finger could go first. */
  drawHint(round, now) {
    const seen = round.herd.filter((a) => a.x > this.cam + 30 && a.x < this.cam + this.W - 30);
    const a = seen.reduce((x, y) => (!x || Math.abs(y.x - round.ship.x - 40) < Math.abs(x.x - round.ship.x - 40) ? y : x), null);
    if (!a) return;
    const { pen, t, ground } = this;
    const k = this.calm ? 0.4 : (now * 0.9) % 1;
    pen.strokeStyle = t.accent2;
    pen.lineWidth = PX * 1.5;
    for (const [r, alpha] of [[22, 1], [22 + ease(k) * 18, 1 - k]]) {
      pen.globalAlpha = alpha;
      pen.beginPath();
      pen.arc(this.snap(a.x), this.snap(ground + a.row * CELL), r, 0, Math.PI * 2);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }

  drawReturn(round, now) {
    if (!this.landed) return;
    const { pen, ground } = this;
    round.herd.forEach((a, i) => {
      const k = this.landed.get(i);
      if (k === undefined || k <= 0) return;
      const home = this.field.herd[i];
      const end = ground + a.row * CELL + TILE - 15;
      pen.save();
      pen.translate(this.snap(home.col * CELL + 7 + Math.sin(k * 7 + a.beat * 6) * 10 * (1 - k)), this.snap(lerp(-50, end, k)));
      if (k < 1) { pen.rotate(Math.sin(k * 14 + a.beat * 6) * 0.13 * (1 - k)); pen.drawImage(this.chute, -18, -34, 36, 20); }
      pen.scale(a.flip ? -1 : 1, 1);
      const image = (a.prize ? this.prize : this.poses).stand;
      pen.drawImage(image, -25, -15, image.width * PX, image.height * PX);
      pen.restore();
    });
  }

  /** What animals say, and what a catch was worth. Small, beside whoever it belongs to, and gone in a moment. */
  drawWords(round, now) {
    const { t, ground, hatch, W } = this;
    const say = (text, x, y, before = false) => {
      const w = this.wide(text) + 12;
      const side = before || x + 24 + w > this.cam + W ? -1 : 1;
      const from = this.snap(side > 0 ? x + 24 : x - 24 - w);
      this.box("#ffffff", from, this.snap(y), w, 18);
      this.box("#ffffff", side > 0 ? from - 4 : from + w, this.snap(y) + 10, 4, 4);
      this.write(text, from + 6, this.snap(y) + 4, { fill: "#1a1822" });
    };
    const { bubble, bark } = this;
    if (bubble && bubble.a.state === "up") say(bubble.text, bubble.a.x, ground + bubble.a.row * CELL - bubble.a.alt * this.lift(bubble.a.row) - 16);
    if (bark && this.voice.woof) say(this.voice.woof, round.dog.x, ground + round.dog.row * CELL - 26, true);
    for (const n of this.notes) {
      const y = hatch - 40 - ease(n.age / 0.5) * 22;
      const text = `+${thousands(n.sum)}`;
      const w = this.wide(text, 3) + 10;
      const x = clamp(this.snap(n.x), this.cam + w / 2 + 2, this.cam + W - w / 2 - 2);
      this.box(t.ui, x - w / 2, this.snap(y) - 5, w, 25);
      this.write(text, x, this.snap(y), { px: 3, fill: n.gold ? t.accent2 : t.accent, anchor: "middle" });
    }
    // Somebody is coming who is not on the screen yet.
    const { dog, ship } = round;
    const off = dog.x < this.cam ? -1 : dog.x > this.cam + W ? 1 : 0;
    if (off && ship.power > 0 && Math.abs(dog.x - ship.x) < W && (this.calm || Math.floor(now * 7) % 2)) {
      const x = off < 0 ? this.cam + 6 : this.cam + W - 6;
      const y = ground + dog.row * CELL;
      for (let i = 0; i < 5; i++) this.box(t.accent2, x - off * i * 2 - 1, y - i * 2, 2, i * 4 + 2);
    }
  }

  drawBelow(round, now) {
    const { t, W, H, ground, field, map } = this;
    const y = ground + FIELD + 2;
    this.box(t.ui, 0, y, W, H - y);
    this.box(t.uiLine, 0, y, W, PX);
    this.months ??= monthTicks(this.model.weeks.slice(-53));
    for (const { month, col } of this.months) {
      const x = this.snap(col * CELL - this.cam);
      if (x > -60 && x < W + 10) this.write(month, x, y + 8, { fill: t.muted });
    }
    if (!map) return;
    // The year in small: what is left of it, who is where, and how much of it is on the screen.
    const at = (x) => map.x + (x / CELL) * map.cell;
    for (const cell of field.cells) this.box(t.grass[this.levelOf(cell)], map.x + cell.col * map.cell, map.y + cell.row * map.cell, map.cell - (map.cell > 3 ? 1 : 0), map.cell - (map.cell > 3 ? 1 : 0));
    const dot = (color, x, row) => { this.box(t.ui, at(x) - 3, map.y + row * map.cell - 1, 6, 6); this.box(color, at(x) - 2, map.y + row * map.cell, 4, 4); };
    for (const a of round.herd) if (a.state !== "gone") dot(a.prize ? t.accent2 : t.text, a.x, a.row);
    dot(t.grass.length && t.barn ? DOG.colors.R : t.accent2, round.dog.x, round.dog.row);
    const tall = 7 * map.cell;
    const [l, r] = [clamp(at(this.cam), 0, W), clamp(at(this.cam + W), 0, W)];
    for (const [x, s] of [[l, 1], [r - 2, -1]]) { this.box(t.muted, x, map.y - 4, 2, tall + 7); this.box(t.muted, s > 0 ? x : x - 4, map.y - 4, 6, 2); this.box(t.muted, s > 0 ? x : x - 4, map.y + tall + 1, 6, 2); }
    // The handle a thumb takes hold of.
    const x = this.snap(clamp(at(round.ship.x), map.x, map.x + 53 * map.cell));
    this.box(t.accent, x - 1, map.y - 4, 2, tall + 12);
    this.box(t.accent, x - 11, map.y + tall + 8, 22, 12);
    this.box(t.ui, x - 5, map.y + tall + 12, 2, 4); this.box(t.ui, x - 1, map.y + tall + 12, 2, 4); this.box(t.ui, x + 3, map.y + tall + 12, 2, 4);
  }

  /** How large the score can be for the most this year has to give, so that it never changes size half way. */
  scoreSize(room) {
    const most = thousands(this.field.total);
    for (const px of [3, 2]) for (const short of this.beat > 9999 ? [false, true] : [false]) {
      const tail = this.beat ? (short ? `/${Math.ceil(this.beat / 1000)}K` : `/${thousands(this.beat)}`) : "100%";
      if (this.wide(most, px) + 8 + this.wide(tail) <= room) return { px, short };
    }
    return { px: 2, short: this.beat > 9999 };
  }

  /** The thin bar at the top. It is the only place the game talks to the player. */
  drawTop(round, now) {
    const { t, W } = this;
    const late = round.phase !== "ready" && round.time <= RULES.hurry;
    this.box(t.ui, 0, 0, W, HUD);
    this.box(t.uiLine, 0, HUD - PX, W, PX);
    const share = round.time / RULES.seconds;
    this.box(late ? t.accent2 : t.accent, 0, HUD - PX, this.snap(W * share), PX);
    const seconds = late && round.time > 0 ? round.time.toFixed(1) : String(Math.ceil(round.time));
    const grow = late && !this.calm && round.time > 0 && round.time % 1 > 0.82;
    if (!this.photo) this.write(seconds, 12, grow ? 6 : 8, { px: grow ? 4 : 3, fill: late ? t.accent2 : t.text });
    const score = thousands(Math.round(this.shown));
    const ahead = this.beat && round.taken > this.beat;
    // The score keeps to the middle, clear of the seconds at their largest and of the way out.
    const from = this.photo ? 14 : 12 + this.wide("8.8", 4) + 10;
    const to = this.photo ? W - 14 : W - 48 / this.css;
    const { px, short } = this.scoreSize(to - from);
    const tail = this.beat && !ahead ? `/${short ? `${Math.ceil(this.beat / 1000)}K` : thousands(this.beat)}` : `${percent({ field: round.field, taken: Math.round(this.shown) })}%`;
    const w = this.wide(score, px) + 8 + this.wide(tail);
    const x = Math.round(clamp(W / 2 - w / 2, from, Math.max(from, to - w)));
    this.write(score, x, 8 + (3 - px) * 3 - Math.round(this.bump * 2), { px, fill: ahead ? t.accent2 : t.text });
    this.write(tail, x + this.wide(score, px) + 8, 11, { fill: t.muted });
    if (W > 500) this.write(this.clip(round.field.login, x - from - 14), from, 11, { fill: t.accent });
    if (this.photo) for (const [bx, by, bw, bh] of [[0, 0, W, PX], [0, this.H - PX, W, PX], [0, 0, PX, this.H], [W - PX, 0, PX, this.H]]) this.box(t.uiLine, bx, by, bw, bh);
    const news = this.news;
    if (!news) return;
    const lines = this.lines();
    const deep = LINE * lines.length + 4;
    const slide = this.calm ? 0 : Math.round((1 - ease(Math.min(news.age * 7, news.left * 7))) * (deep + PX));
    const y = HUD - slide;
    const pen = this.pen;
    pen.save();
    pen.beginPath();
    pen.rect(0, HUD, W, deep + 4);
    pen.clip();
    this.box(news.loud ? t.accent2 : t.ui, 0, y, W, deep);
    this.box(news.loud ? t.accent2 : t.uiLine, 0, y + deep, W, PX);
    lines.forEach(({ text, lead }, i) => this.write(text, W / 2, y + 4 + i * LINE, { fill: news.loud ? t.ui : lead ? t.accent2 : t.text, anchor: "middle" }));
    pen.restore();
  }
}
