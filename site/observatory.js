import { CELL, RULES, TILE } from "./src/game.js";
import { clamp, lerp, mix, mulberry32 } from "./src/util.js";
import { FIELD, HUD, Scene, canvasOf, ease, jumpOf } from "./scene.js";

const MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";
const TURN = Math.PI * 2;

/**
 * The same game where there are no cows: smooth lines and system fonts, a year of signal for a
 * field, a star over every busy stretch, and a comet that does not like to see them go.
 */
export class Observatory extends Scene {
  voice = {
    place: "sky", guard: "the comet", many: "in one beam", prize: "The brightest one", woof: "",
    bite: ["The comet cut the beam. Fly off, it is slower than you", "The comet cut the beam\nFly off, it is slower"],
  };

  wake() {
    const { t } = this;
    this.animal = { says: "" };
    this.t = {
      ...t, beam: t.accent, soil: t.ui, fence: t.uiLine, hillNear: t.ui, light1: t.accent2,
      // Nothing, then green, cyan and violet: the colours the bars of this theme climb through.
      grass: [t.grid, mix(t.grid, t.accent3, 0.4), mix(t.grid, t.accent3, 0.85), mix(t.accent3, t.accent, 0.75), t.accent],
      blade: [t.accent, t.accent, t.accent, t.accent, t.accent], tuft: [t.accent2, t.accent2],
    };
    this.reset();
  }

  paintSky() {
    const { t } = this;
    this.sky = canvasOf(this.canvas.width, this.ground * this.scale);
    const pen = this.sky.getContext("2d");
    pen.scale(this.scale, this.scale);
    const wash = pen.createLinearGradient(0, 0, this.W, this.ground);
    [[0, t.sky[0]], [0.55, t.sky[1]], [1, t.sky[2]]].forEach(([at, color]) => wash.addColorStop(at, color));
    pen.fillStyle = wash;
    pen.fillRect(0, 0, this.W, this.ground);
    for (const [x, y, r, color] of [[0.8, 0.25, 0.42, t.accent2], [0.1, 0.8, 0.5, t.accent]]) {
      const glow = pen.createRadialGradient(this.W * x, this.ground * y, 0, this.W * x, this.ground * y, this.W * r);
      glow.addColorStop(0, `${color}22`);
      glow.addColorStop(1, `${color}00`);
      pen.fillStyle = glow;
      pen.fillRect(0, 0, this.W, this.ground);
    }
    // A chart of the sky: circles round a pole that is off to the side.
    pen.strokeStyle = t.grid;
    pen.lineWidth = 1;
    for (let r = 90; r < 900; r += 70) { pen.beginPath(); pen.arc(this.W * 0.8, HUD + (this.ground - HUD) * 0.3, r, 0, TURN); pen.stroke(); }
    const rand = mulberry32(11);
    this.stars = Array.from({ length: Math.round((this.W * this.ground) / 1900) }, () => ({ x: rand() * this.W, y: HUD + rand() * (this.ground - HUD - 20), beat: rand() * 6, r: 0.5 + rand() ** 3 }));
  }
  paintLand() {}
  paintField() { this.taken = new Set(); this.levels = new Map(this.field.cells.map((c) => [c, c.level])); }
  paintDay(cell, level) { this.levels.set(cell, level); }

  // System fonts are as wide as they are, so here the canvas measures them.
  font(px) { return px > 2 ? `700 ${px * 6.4}px ${MONO}` : `600 12.5px ${MONO}`; }
  wide(text, px = 2) { this.pen.font = this.font(px); return this.pen.measureText(text).width; }
  write(text, x, y, { px = 2, fill = this.t.text, anchor = "start" } = {}) {
    const { pen } = this;
    pen.font = this.font(px);
    pen.fillStyle = fill;
    pen.textAlign = anchor === "middle" ? "center" : anchor;
    pen.textBaseline = "alphabetic";
    pen.fillText(text, x, y + px * 5 + (px > 2 ? 0 : -0.5));
    return pen.measureText(text).width;
  }

  /** A light with a soft edge. */
  glow(x, y, r, color, alpha = 1) {
    const { pen } = this;
    const light = pen.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `${color}${Math.round(clamp(alpha, 0, 1) * 150).toString(16).padStart(2, "0")}`);
    light.addColorStop(1, `${color}00`);
    pen.fillStyle = light;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  }
  disc(x, y, r, color, alpha = 1) { const { pen } = this; pen.globalAlpha = alpha; pen.fillStyle = color; pen.beginPath(); pen.arc(x, y, Math.max(0.1, r), 0, TURN); pen.fill(); pen.globalAlpha = 1; }

  drawSky(round, now) {
    this.pen.drawImage(this.sky, 0, 0, this.sky.width / this.scale, this.sky.height / this.scale);
    for (const s of this.stars) this.disc(s.x, s.y, s.r, this.t.star, this.calm ? 0.5 : 0.35 + 0.35 * Math.sin(now * 1.2 + s.beat));
    const dawn = round.phase === "ready" ? 0 : clamp(1 - round.time / RULES.hurry, 0, 1);
    if (!dawn) return;
    const glow = this.pen.createLinearGradient(0, this.ground - 140, 0, this.ground);
    glow.addColorStop(0, `${this.t.accent2}00`);
    glow.addColorStop(1, `${this.t.accent2}66`);
    this.pen.fillStyle = glow;
    this.pen.globalAlpha = dawn;
    this.pen.fillRect(0, this.ground - 140, this.W, 140);
    this.pen.globalAlpha = 1;
  }

  drawLand() {
    const { t, pen, ground, field, W } = this;
    this.box(t.ui, this.cam, ground - 2, W, FIELD + 6);
    this.box(t.uiLine, this.cam, ground - 5, W, 1);
    for (const cell of field.cells) {
      const level = this.levels.get(cell);
      pen.globalAlpha = level ? 0.62 : 1;
      pen.fillStyle = t.grass[level];
      pen.beginPath();
      pen.roundRect(cell.col * CELL + 0.5, ground + cell.row * CELL + 0.5, TILE - 1, TILE - 1, 3);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  drawBeam(round) {
    const { ship } = round;
    if (ship.power <= 0) return;
    const { pen, t, hatch } = this;
    const deep = (this.rise + FIELD) * ease(ship.power);
    const light = pen.createLinearGradient(0, hatch, 0, hatch + deep);
    const strong = t.id === "dark" ? "66" : "55";
    light.addColorStop(0, `${t.accent}${strong}`);
    light.addColorStop(1, `${t.accent}14`);
    pen.fillStyle = light;
    pen.beginPath();
    pen.moveTo(ship.x - 12, hatch); pen.lineTo(ship.x + 12, hatch); pen.lineTo(ship.x + 26, hatch + deep); pen.lineTo(ship.x - 26, hatch + deep);
    pen.fill();
    pen.strokeStyle = t.accent;
    pen.lineWidth = 0.8;
    for (const side of [-1, 1]) { pen.globalAlpha = 0.5; pen.beginPath(); pen.moveTo(ship.x + side * 12, hatch); pen.lineTo(ship.x + side * 26, hatch + deep); pen.stroke(); }
    for (let i = 0; i < 4 && !this.calm; i++) {
      const k = (this.age * 0.9 + i / 4) % 1;
      const y = deep * (1 - k);
      pen.globalAlpha = 0.6 * k;
      pen.beginPath();
      pen.ellipse(ship.x, hatch + y, 12 + (y / (this.rise + FIELD)) * 14, 2.4, 0, 0, TURN);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }

  /** The lines between the stars that are still there. */
  drawChart(round) {
    const { pen, t, ground } = this;
    const left = round.herd.filter((a) => a.state === "graze");
    pen.strokeStyle = t.accent;
    pen.globalAlpha = 0.32;
    pen.lineWidth = 0.8;
    pen.beginPath();
    left.forEach((a, i) => { const y = ground + a.row * CELL + 5; if (i && a.x - left[i - 1].x < 70) pen.lineTo(a.x, y); else pen.moveTo(a.x, y); });
    pen.stroke();
    pen.globalAlpha = 1;
  }

  drawAnimal(a, now) {
    const { pen, t, ground, hatch } = this;
    const air = a.state === "up" || a.state === "fall";
    const y = ground + a.row * CELL + 5 - a.alt * this.lift(a.row);
    const near = 1 - clamp((y - hatch) / 50, 0, 1);
    const size = (a.prize ? 6.6 : 3.6 + a.mass * 1.2) * (a.state === "up" ? 1 - near * 0.6 : 1);
    const color = a.prize ? t.text : mix(t.accent, t.text, t.id === "dark" ? 0.62 : 0.4);
    if (air) { pen.strokeStyle = t.accent; pen.globalAlpha = 0.5; pen.lineWidth = 1.4; pen.beginPath(); pen.moveTo(a.x, y); pen.lineTo(a.x - a.u * 0.12, y + clamp(a.v * 0.09, -26, 26)); pen.stroke(); pen.globalAlpha = 1; }
    this.glow(a.x, y, size * 3.6, color, 0.75 + (this.calm ? 0 : 0.2 * Math.sin(now * 2 + a.beat * 6)));
    this.disc(a.x, y, size, color);
    pen.strokeStyle = color;
    pen.lineWidth = 0.9;
    pen.beginPath();
    const reach = size * 2.3;
    const turn = air && !this.calm ? a.t * 2 : 0;
    for (let i = 0; i < 4; i++) { const at = turn + (i * TURN) / 4; pen.moveTo(a.x + Math.cos(at) * size, y + Math.sin(at) * size); pen.lineTo(a.x + Math.cos(at) * reach, y + Math.sin(at) * reach); }
    pen.stroke();
    if (a.prize) { pen.strokeStyle = t.accent2; pen.lineWidth = 1.4; pen.setLineDash([4, 4]); pen.lineDashOffset = this.calm ? 0 : -now * 6; pen.beginPath(); pen.arc(a.x, y, 14, 0, TURN); pen.stroke(); pen.setLineDash([]); }
  }

  /** The comet runs along the ground, gathers itself, and arcs up at whatever hangs low. */
  drawDog(round) {
    const { pen, t, ground } = this;
    const { dog } = round;
    const jump = jumpOf(dog);
    const leap = Math.sin(jump * Math.PI) * (RULES.reach - 8) * this.lift(dog.row);
    const wait = dog.mood === "leap" && jump === 0;
    const y = ground + dog.row * CELL + 6 - leap;
    const size = wait ? 5 + (this.calm ? 1 : Math.sin(dog.t * 50) * 1.5) : 6.5;
    const back = jump > 0 && jump < 1 ? [0, 26 * Math.cos(jump * Math.PI)] : [-clamp(dog.v * 0.28, -44, 44), -3];
    for (let i = 7; i > 0; i--) this.disc(dog.x + (back[0] * i) / 7, y + (back[1] * i) / 7, size * (1 - i / 9), t.accent2, 0.16);
    this.glow(dog.x, y, 24, t.accent2, 0.9);
    this.disc(dog.x, y, size, t.accent2);
    this.disc(dog.x, y, size * 0.45, t.ui);
  }

  drawShip(round, now) {
    const { pen, t, hatch } = this;
    const { ship } = round;
    const jam = ship.jam > 0 && !this.calm ? Math.sin(now * 60) * 2.2 * ship.jam : 0;
    pen.save();
    pen.translate(ship.x + jam, hatch - 6 + (this.calm ? 0 : Math.sin(now * 3)) - (this.finale > 0.5 ? (this.finale - 0.5) ** 2 * 260 : 0));
    pen.rotate(((this.lean + jam) * Math.PI) / 180);
    const k = Math.sin(this.squash * Math.PI) * 0.12;
    pen.scale(1 + k, 1 - k);
    this.glow(0, 2, 46, t.accent, 0.35);
    pen.lineWidth = 1.6;
    pen.strokeStyle = t.accent;
    pen.fillStyle = mix(t.ui, t.accent, 0.22);
    pen.beginPath(); pen.arc(0, -7, 13, Math.PI, 0); pen.closePath(); pen.fill(); pen.stroke();
    this.disc(0, -11, 3.2, t.accent3);
    pen.fillStyle = mix(t.ui, t.accent, 0.12);
    pen.beginPath(); pen.ellipse(0, -2, 40, 8, 0, 0, TURN); pen.fill(); pen.stroke();
    for (let i = -2; i <= 2; i++) this.disc(i * 13, -1.5 - Math.abs(i) * 0.4, 1.7, ship.jam > 0 ? t.faint : i % 2 ? t.accent2 : t.accent3, this.calm ? 1 : 0.55 + 0.45 * Math.sin(now * 7 + i));
    pen.restore();
  }

  drawRound(round, now) {
    const { t, ground } = this;
    const { ship } = round;
    if (ship.power < 1 && round.phase !== "over") {
      this.box(t.accent, ship.x - RULES.hold, ground, RULES.hold * 2, FIELD - 2, 0.1 * (1 - ship.power));
      for (const side of [-1, 1]) this.box(t.accent, ship.x + side * RULES.hold - (side > 0 ? 6 : 0), ground + FIELD - 1, 6, 1.4, 0.9);
    }
    this.drawChart(round);
    this.drawBeam(round);
    for (const a of round.herd) if (a.state !== "gone") this.drawAnimal(a, now);
    this.drawDog(round);
    if (this.hint && round.phase === "ready") this.drawHint(round, now);
    this.drawReturn(round, now);
    this.drawShip(round, now);
    for (const b of this.bits) {
      const k = (b.age / b.life) ** 2;
      if (b.home) this.disc(lerp(b.home.x, ship.x, k), lerp(ground + b.home.y, this.hatch, k) - Math.sin(k * Math.PI) * 18, lerp(4, 1, k), b.color);
      else this.disc(b.x, ground + b.y, 1.2, b.color, 1 - k);
    }
    this.drawWords(round, now);
  }

  drawReturn(round, now) {
    if (!this.landed) return;
    round.herd.forEach((a, i) => {
      const k = this.landed.get(i);
      if (k === undefined || k <= 0) return;
      const home = this.field.herd[i];
      const x = home.col * CELL + 7 + (1 - k) * 90;
      const end = a.row * CELL + 5;
      this.drawAnimal({ ...a, x, alt: ((1 - k) * (this.ground + end + 40)) / this.lift(a.row), state: k < 1 ? "fall" : "graze", u: -200, v: 260, t: 0 }, now);
    });
  }
}
