import { clamp, hashString, mulberry32 } from "./util.js";

/**
 * The rules of the game in the playground, and nothing about how it looks. A herd carries the
 * whole year between its animals, a saucer takes them away and a dog brings them back.
 * Lengths are the units the pasture is drawn in, heights grow upwards, time is in seconds.
 */
export const CELL = 16;
export const TILE = 14;
const WEEKS = 53;

export const RULES = {
  seconds: 45,
  /** With this much left the dog is wide awake. */
  hurry: 10,
  herd: 36,
  /** From the hatch down to the first row of the field. */
  sky: 190,
  /** The ship. `grip` is how fast it takes a new speed: at 11 it has two thirds of it in a tenth of a second. */
  speed: 430, hauling: 165, burden: 0.12, grip: 11,
  /** The beam reaches `hold` to each side. An animal that swings further out than `slip` falls. */
  hold: 23, slip: 30, string: 48, drag: 2.6, charge: 0.12, jam: 1.2, lift: 640, crowd: 1.2,
  /** The dog leaps this high. `gap` is how close to the beam it has to be, and `crouch` the warning it gives. */
  reach: 56, gap: 24, crouch: 0.3, air: 0.42, run: 155, trot: 65, awake: 1.25, proud: 1.6,
  /** Holding on where it has just bitten costs a second bite. The dog then sits for as long as the heaviest lift needs. */
  spot: 40, smug: 3,
};

/** One field for everybody: the same year on a phone and on a desktop, or a score would mean nothing. */
export function plant(model) {
  const cells = model.weeks.slice(-WEEKS).flatMap((week, col) =>
    week.days.map((day, row) => day && { ...day, col, row, owners: [] }).filter(Boolean));
  const width = Math.min(WEEKS, model.weeks.length) * CELL;
  const active = cells.filter((c) => c.count > 0).sort((a, b) => b.count - a.count || (a.date < b.date ? 1 : -1));
  const total = active.reduce((sum, c) => sum + c.count, 0);

  const herd = [];
  const clear = (c) => herd.every((h) => Math.abs(h.col - c.col) >= 3 || Math.abs(h.row - c.row) >= 2);
  const near = (c) => herd.filter((h) => Math.abs(h.col - c.col) < 4).length;
  /** The busiest days first, but no more than a few animals to a month, so the whole year is worth a visit. */
  for (const day of active) {
    if (herd.length === RULES.herd) break;
    if (clear(day) && near(day) < 3) herd.push({ col: day.col, row: day.row, date: day.date, days: [] });
  }
  // Every day belongs to the animal nearest to it. Taking that animal takes the day.
  for (const day of active) {
    const far = (h) => (h.col - day.col) ** 2 + (h.row - day.row) ** 2;
    herd.reduce((a, b) => (far(b) < far(a) ? b : a)).days.push(day);
  }
  for (const h of herd) h.count = h.days.reduce((sum, d) => sum + d.count, 0);

  // A quiet year has few busy days, so some of them feed more than one animal.
  const family = new Map(herd.map((h) => [h, [h]]));
  const spots = cells.filter((c) => c.count === 0);
  while (herd.length && herd.length < RULES.herd) {
    const [lead, group] = [...family].reduce((a, b) => (b[0].count / b[1].length > a[0].count / a[1].length ? b : a));
    if (lead.count < (group.length + 1)) break;
    const spot = spots.filter(clear).sort((a, b) => (a.col - lead.col) ** 2 + (a.row - lead.row) ** 2 - (b.col - lead.col) ** 2 - (b.row - lead.row) ** 2)[0];
    if (!spot) break;
    const calf = { col: spot.col, row: spot.row, date: lead.date, days: lead.days };
    group.push(calf);
    herd.push(calf);
  }
  for (const [lead, group] of family) {
    const sum = lead.count;
    group.forEach((h, i) => { h.count = Math.floor(sum / group.length) + (i < sum % group.length ? 1 : 0); });
  }
  herd.sort((a, b) => a.col - b.col || a.row - b.row);
  herd.forEach((h, i) => { for (const day of h.days) day.owners.push(i); });
  return { login: model.login, width, cells, herd, total };
}

/** How far an animal in this row travels to the hatch, from where its feet are. */
export const climb = (row) => RULES.sky + row * CELL + TILE - 16;

/** The one animal that carries the most, and among equals the one from the busiest day. There is none when they are all worth the same. */
function golden(herd) {
  const day = (h) => Math.max(...h.days.map((d) => d.count));
  const [first] = [...herd].sort((a, b) => b.count - a.count || day(b) - day(a) || (a.date < b.date ? 1 : -1));
  return herd.some((h) => h.count < first.count) ? first : null;
}

export function newRound(field) {
  const rand = mulberry32(hashString(`${field.login}:round`));
  const prize = golden(field.herd);
  const herd = field.herd.map((h) => ({
    x: h.col * CELL + TILE / 2, u: 0, row: h.row, alt: 0, v: 0, t: 0, state: "graze",
    count: h.count, date: h.date,
    /** The more of the year it carries, next to the rest of the herd, the harder it is to lift. Most of them are light. */
    mass: 1 + 1.1 * (field.herd.filter((o) => o.count < h.count).length / field.herd.length) ** 2, prize: h === prize,
    flip: rand() > 0.5, beat: rand(),
  }));
  const start = herd.length ? herd[Math.floor(herd.length * 0.3)].x : field.width / 2;
  return {
    field, herd, taken: 0, time: RULES.seconds, clock: 0, phase: "ready",
    ship: { x: clamp(start - 90, 40, field.width - 40), v: 0, power: 0, jam: 0, load: 0 },
    dog: { x: field.width * 0.72, v: 0, row: 3, mood: "run", t: 0, won: null, rest: 0 },
    stats: { lifts: 0, dropped: 0, bitten: 0, close: 0, haul: 0 },
    events: [],
  };
}

export const share = (round) => (round.field.total ? round.taken / round.field.total : 0);
/** Whole per cent, and a hundred only when nothing is left. */
export const percent = (round) => (round.taken === round.field.total ? 100 : Math.min(99, Math.round(share(round) * 100)));

const RANKS = {
  farm: [
    [0, "You came for the view."], [1, "The farmer has not noticed yet."], [20, "The farmer blames the neighbour."], [40, "The farmer sleeps outside from now on."],
    [60, "The farmer is on the evening news."], [80, "The farmer is selling the farm."], [100, "There is no farm."],
  ],
  sky: [
    [0, "You came for the view."], [1, "Nobody has noticed yet."], [20, "The astronomer is cleaning the lens."], [40, "The astronomer is counting again."],
    [60, "The star charts are being reprinted."], [80, "It is very dark out there."], [100, "There is no sky."],
  ],
};
/** What the neighbours make of it. */
export const rank = (round, place = "farm") => RANKS[place].filter(([least]) => percent(round) >= least).at(-1)[1];

/** The animal a finger means when it lands near one, or just the place. */
export function animalAt(round, x) {
  const near = round.herd.filter((a) => a.state !== "gone").reduce((a, b) => (!a || Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a), null);
  return near && Math.abs(near.x - x) < 26 ? near.x : x;
}

/** One finger both steers and beams: the beam comes on where the ship arrives, and stays on while it only drifts. */
export const thumb = (round, aim, was) => Math.abs(aim - round.ship.x) < (was ? 64 : 15);

/** The way down, for an animal the beam has let go of. */
function fall(a, field, dt, say) {
  a.v -= 1100 * dt;
  a.u *= Math.exp(-2 * dt);
  a.x = clamp(a.x + a.u * dt, 8, field.width - 8);
  a.alt += a.v * dt;
  if (a.alt <= 0) { Object.assign(a, { alt: 0, v: 0, u: 0, state: "graze", t: 0 }); say("land", { animal: a }); }
}

/**
 * Moves the round on by `dt`, always the same small step. `input` is `steer` from -1 to 1, or `aim`,
 * a place to fly to, and whether the `beam` is held. What happened is left in `round.events`.
 */
export function step(round, input, dt = 1 / 120) {
  const { ship, dog, herd, field } = round;
  round.events.length = 0;
  const say = (type, more) => round.events.push({ type, ...more });
  round.clock += dt;
  if (round.phase === "over") {
    // Nothing counts any more, but whatever is in the air still comes down.
    ship.power = Math.max(0, ship.power - dt / 0.2);
    dog.t += dt;
    dog.v = 0;
    if (dog.mood === "leap" && dog.t > RULES.crouch + RULES.air) Object.assign(dog, { mood: "run", t: 0 });
    for (const a of herd) if (a.state === "fall") fall(a, field, dt, say);
    return round;
  }
  // Flying costs nothing. The clock starts with the first beam.
  if (round.phase === "ready" && input.beam) { round.phase = "play"; say("go"); }

  // --- time -----------------------------------------------------------------
  const before = round.time;
  if (round.phase !== "ready") round.time = Math.max(0, round.time - dt);
  const late = round.time <= RULES.hurry;
  if (late && before > RULES.hurry) say("hurry");
  if (round.time === 0 && round.phase === "play") { round.phase = "last"; say("time"); }

  // --- the ship ---------------------------------------------------------------
  const lifting = herd.filter((a) => a.state === "up");
  ship.load = lifting.reduce((sum, a) => sum + a.mass, 0);
  ship.jam = Math.max(0, ship.jam - dt);
  // Whatever is in the beam when time runs out still counts, as long as the beam is held.
  const on = Boolean(input.beam) && ship.jam === 0 && (round.phase === "play" || lifting.length > 0);
  ship.power = clamp(ship.power + (on ? dt / RULES.charge : -dt / 0.06), 0, 1);
  const top = on ? RULES.hauling / (1 + RULES.burden * ship.load) : RULES.speed;
  const wish = input.aim === null || input.aim === undefined ? (input.steer ?? 0) * top : clamp((input.aim - ship.x) * 7, -top, top);
  ship.v += (wish - ship.v) * (1 - Math.exp(-RULES.grip * dt));
  ship.x += ship.v * dt;
  if (ship.x < 0 || ship.x > field.width) { ship.x = clamp(ship.x, 0, field.width); ship.v = 0; }

  // --- the herd ------------------------------------------------------------------
  // One beam, however many are in it: the fuller it is, the slower they all rise.
  const pull = RULES.lift / (1 + RULES.crowd * Math.max(0, lifting.length - 1));
  const drop = (a, why) => { a.state = "fall"; a.v = Math.min(a.v, 60); round.stats.dropped++; say("drop", { animal: a, why }); };
  for (const a of herd) {
    a.t += dt;
    const off = Math.abs(a.x - ship.x);
    if ((a.state === "graze" || a.state === "fall") && on && ship.power === 1 && off < RULES.hold) {
      if (a.state === "graze") round.stats.lifts++;
      Object.assign(a, { state: "up", t: 0, v: Math.max(0, a.v), close: false });
      say("catch", { animal: a });
    }
    if (a.state === "up") {
      if (!on) drop(a, "let go");
      else if (off > RULES.slip) drop(a, "swung out");
      else {
        // A weight on a string: it lags behind the ship, swings past it and settles.
        a.u += ((ship.x - a.x) * RULES.string - a.u * RULES.drag) * dt;
        a.x += a.u * dt;
        // It takes a moment to get four hooves off the ground, and then nothing holds it back.
        if (a.t > 0.12) a.v = Math.min(470, a.v + (pull / a.mass) * dt);
        a.alt += a.v * dt;
        if (a.alt >= climb(a.row)) {
          a.state = "gone";
          round.taken += a.count;
          say("taken", { animal: a });
        }
      }
    } else if (a.state === "fall") fall(a, field, dt, say);
  }
  const up = herd.filter((a) => a.state === "up");
  round.stats.haul = Math.max(round.stats.haul, up.length);

  // --- the dog ------------------------------------------------------------------------
  const pace = late ? RULES.awake : 1;
  dog.t += dt;
  const under = Math.abs(dog.x - ship.x) < RULES.gap;
  const lowest = up.reduce((low, a) => (!low || a.alt < low.alt ? a : low), null);
  if (dog.mood === "leap") {
    if (dog.t >= RULES.crouch && !dog.bit) {
      dog.bit = true;
      if (lowest && lowest.alt < RULES.reach && under) {
        round.stats.bitten++;
        ship.jam = RULES.jam;
        ship.power = 0;
        say("bite", { animal: lowest });
        for (const a of up) drop(a, "bitten");
        const again = dog.won !== null && Math.abs(ship.x - dog.won) < RULES.spot;
        Object.assign(dog, { mood: "proud", t: 0, won: again ? null : ship.x, rest: again ? RULES.smug : RULES.proud });
      } else if (lowest && under) { round.stats.close++; say("close", { animal: lowest }); }
    }
    if (dog.mood === "leap" && dog.t > RULES.crouch + RULES.air) Object.assign(dog, { mood: "run", t: 0 });
  } else if (dog.mood === "proud") {
    if (dog.t > dog.rest) Object.assign(dog, { mood: "run", t: 0 });
  } else if (under && lowest && lowest.alt < RULES.reach + 60 && !lowest.close) {
    lowest.close = true;
    Object.assign(dog, { mood: "leap", t: 0, bit: false });
    say("leap");
  }
  const chase = dog.mood === "run" && round.phase !== "ready" ? (on ? RULES.run : RULES.trot) * pace : 0;
  const goal = clamp((ship.x - dog.x) * 6, -chase, chase);
  dog.v += (goal - dog.v) * (1 - Math.exp(-7 * dt));
  dog.x += dog.v * dt;
  if (lowest) dog.row += clamp(lowest.row - dog.row, -9 * dt, 9 * dt);

  // --- the end ---------------------------------------------------------------------------
  if ((round.phase === "last" && up.length === 0) || herd.every((a) => a.state === "gone")) {
    round.phase = "over";
    say("over");
  }
  return round;
}
