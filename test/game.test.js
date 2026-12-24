import assert from "node:assert/strict";
import { test } from "node:test";
import { careless, masher, practised } from "../scripts/pilots.mjs";
import { RULES, animalAt, climb, newRound, percent, plant, rank, step, thumb } from "../src/game.js";
import { buildModel, sampleProfile } from "../src/index.js";

const DT = 1 / 120;
const years = (change, seed = 7) => { const p = sampleProfile({ seed, login: `farm-${seed}` }); return { ...p, days: p.days.map((d, i) => ({ ...d, count: change(d.count, i) })) }; };
const FIELDS = {
  sample: sampleProfile(),
  dense: years((c, i) => c * 3 + 4 + (i % 7), 4),
  sparse: years((c, i) => (i % 23 === 0 ? c + 1 : 0), 5),
  "two days": years((c, i) => (i === 100 || i === 240 ? 6 : 0)),
  "one wild day": years((c, i) => (i === 200 ? 900 : c)),
};
const fieldOf = (raw) => plant(buildModel(raw, { now: 0 }));
/** A round with one animal of the given mass in row 3, and the dog out of the way unless it is asked for. */
function lone({ mass = 1, dog = 5000, others = [] } = {}) {
  const round = newRound(fieldOf(sampleProfile()));
  round.herd = [400, ...others].map((x) => ({ ...round.herd[0], x, row: 3, mass, count: 5 }));
  round.ship.x = 400;
  round.dog.x = dog;
  return round;
}
/** Runs until `done` says so and answers how long that took, with everything that happened on the way. */
function run(round, input, done, limit = 60) {
  const events = [];
  let t = 0;
  while (t < limit && !done(round)) { step(round, typeof input === "function" ? input(round, t) : input, DT); events.push(...round.events.map((e) => ({ ...e, at: t }))); t += DT; }
  assert.ok(t < limit, "it never happened");
  return { t, events, types: events.map((e) => e.type) };
}
/** Plays a whole round. `wait` is the longest stretch without taking anything. */
function play(field, pilot) {
  const round = newRound(field);
  const { t, events } = run(round, pilot, (r) => r.phase === "over", 80);
  const marks = [0, ...events.filter((e) => e.type === "taken").map((e) => e.at), t];
  round.wait = Math.max(...marks.slice(1).map((at, i) => at - marks[i]));
  return round;
}
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

test("the herd carries the whole year between its animals, whatever the year was like", () => {
  for (const [name, raw] of Object.entries(FIELDS)) {
    const field = fieldOf(raw);
    const real = raw.days.reduce((sum, d) => sum + d.count, 0);
    assert.equal(field.total, real, name);
    assert.equal(field.herd.reduce((sum, h) => sum + h.count, 0), real, name);
    assert.ok(field.herd.every((h) => h.count > 0), `${name}: an animal worth nothing`);
    assert.ok(field.herd.length >= Math.min(12, real) && field.herd.length <= RULES.herd, `${name}: ${field.herd.length}`);
    // Every day somebody did something is on an animal, and every quiet day is on none.
    for (const c of field.cells) assert.equal(c.owners.length > 0, c.count > 0, `${name} ${c.date}`);
    field.herd.forEach((a, i) => field.herd.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.col - b.col) >= 3 || Math.abs(a.row - b.row) >= 2, `${name}: one stands on another`)));
  }
});

test("an empty year is over before it starts instead of dividing by nothing", () => {
  const round = newRound(fieldOf(years(() => 0)));
  assert.equal(percent(round), 100);
  assert.equal(run(round, { beam: true }, (r) => r.phase === "over").types.at(-1), "over");
});

test("the same hands on the same field always play the same round", () => {
  const field = fieldOf(sampleProfile());
  const [a, b, c] = [practised(3), practised(3), practised(4)].map((pilot) => play(field, pilot));
  assert.deepEqual([a.taken, a.time, a.stats], [b.taken, b.time, b.stats]);
  assert.notDeepEqual([a.stats, a.taken], [c.stats, c.taken]);
});

test("the clock waits for the first beam", () => {
  const round = lone();
  for (let i = 0; i < 600; i++) step(round, { steer: 1, beam: false }, DT);
  assert.equal(round.time, RULES.seconds);
  assert.ok(round.ship.x > 500, "flying about is free");
  step(round, { steer: 0, beam: true }, DT);
  assert.ok(round.time < RULES.seconds);
  assert.deepEqual(round.events.map((e) => e.type), ["go"]);
});

test("the ship answers at once and still has weight", () => {
  const round = lone();
  const start = run(round, { steer: 1 }, (r) => r.ship.v > RULES.speed * 0.66);
  assert.ok(start.t < 0.12, `two thirds of its speed after ${start.t.toFixed(2)} s`);
  run(round, { steer: 1 }, (r) => r.ship.v > RULES.speed * 0.98);
  const from = round.ship.x;
  run(round, { steer: 0 }, (r) => r.ship.v < 4);
  const slide = round.ship.x - from;
  assert.ok(slide > 20 && slide < 50, `slides ${slide.toFixed(0)} units, about the length of an animal`);
  // Sent to a place, it overshoots by less than the beam forgives.
  round.ship.x = 100;
  let far = 0;
  run(round, (r) => { far = Math.max(far, r.ship.x); return { aim: 500 }; }, (r) => Math.abs(r.ship.x - 500) < 1 && Math.abs(r.ship.v) < 2);
  assert.ok(far > 500 && far < 500 + RULES.hold / 2, `overshoots to ${far.toFixed(0)}`);
});

test("a full beam is slow, and so is whatever hangs in it", () => {
  const time = (options) => run(lone(options), { aim: 400, beam: true }, (r) => r.herd[0].state === "gone").t;
  const light = time({});
  assert.ok(light > 0.8 && light < 1.5, `a light one takes ${light.toFixed(2)} s`);
  assert.ok(time({ mass: 2 }) > light * 1.25);
  assert.ok(time({ others: [405, 395] }) > light * 1.5);
  const speed = (mass) => { const r = lone({ mass }); run(r, { aim: 400, beam: true }, (q) => q.herd[0].alt > 60); let top = 0; for (let i = 0; i < 20; i++) { step(r, { steer: 1, beam: true }, DT); top = Math.max(top, r.ship.v); } return top; };
  assert.ok(speed(1) < RULES.speed / 3);
  assert.ok(speed(2) < speed(1));
});

test("what hangs in the beam gathers speed, lags, swings past and can be flung out", () => {
  const round = lone({ mass: 2 });
  const heights = [];
  run(round, (r, t) => { heights.push(r.herd[0].alt); return { aim: 400, beam: true }; }, (r) => r.herd[0].alt > 60);
  const at = (k) => heights[Math.floor(heights.length * k)];
  assert.ok(at(0.99) - at(0.75) > 2 * (at(0.5) - at(0.25)), "it accelerates");
  run(round, { steer: 1, beam: true }, (r) => r.herd[0].alt > 110);
  assert.ok(round.herd[0].x < round.ship.x - 3, "it trails behind");
  const passed = run(round, { steer: 0, beam: true }, (r) => r.herd[0].x > r.ship.x + 1 || r.herd[0].state !== "up");
  assert.equal(round.herd[0].state, "up");
  assert.ok(passed.t < 0.6, "it swings past when the ship stops");
  // Turning round while it is still swinging the other way throws it.
  const rough = lone({ mass: 2 });
  run(rough, { aim: 400, beam: true }, (r) => r.herd[0].alt > 15);
  const thrown = run(rough, (r, t) => ({ steer: t < 0.4 ? 1 : -1, beam: true }), (r) => r.events.some((e) => e.type === "drop"));
  assert.equal(thrown.events.find((e) => e.type === "drop").why, "swung out");
});

test("letting go drops it, and it can be caught again on the way down", () => {
  const round = lone();
  run(round, { aim: 400, beam: true }, (r) => r.herd[0].alt > 150);
  run(round, { aim: 400, beam: false }, (r) => r.herd[0].v < -80);
  assert.equal(round.herd[0].state, "fall");
  const { types } = run(round, { aim: 400, beam: true }, (r) => r.herd[0].state === "gone");
  assert.ok(types.includes("catch") && !types.includes("land"));
  assert.equal(round.taken, 5);
  assert.equal(round.stats.dropped, 1);
});

test("the dog pulls down what hangs low, and only snaps at what is out of reach", () => {
  // It arrives while the animal is still low.
  const caught = lone({ mass: 2.1, dog: 420 });
  const bite = run(caught, { aim: 400, beam: true }, (r) => r.ship.jam > 0);
  assert.deepEqual(bite.types.filter((t) => ["catch", "leap", "bite", "drop"].includes(t)), ["catch", "leap", "bite", "drop"]);
  const warned = bite.events.find((e) => e.type === "bite").at - bite.events.find((e) => e.type === "leap").at;
  assert.ok(warned >= 0.25, `it crouches for ${warned.toFixed(2)} s first, which somebody can see`);
  assert.equal(caught.herd[0].state, "fall");
  for (let i = 0; i < 30; i++) step(caught, { aim: 400, beam: true }, DT);
  assert.equal(caught.ship.power, 0, "the beam stays dark for a while");
  // It arrives too late.
  const missed = lone({ dog: 400 + RULES.gap + 50 });
  const close = run(missed, { aim: 400, beam: true }, (r) => r.herd[0].state === "gone");
  assert.ok(close.types.includes("close") && !close.types.includes("bite"), String(close.types));
  assert.equal(missed.stats.close, 1);
});

test("one animal is golden at most: the one that carries the most, or none when they are all worth the same", () => {
  for (const [name, raw] of Object.entries(FIELDS)) {
    const { herd } = newRound(fieldOf(raw));
    const [most, least] = [Math.max, Math.min].map((pick) => pick(...herd.map((a) => a.count)));
    const gold = herd.filter((a) => a.prize);
    assert.equal(gold.length, most === least ? 0 : 1, `${name}: ${gold.length} golden`);
    if (gold.length) assert.equal(gold[0].count, most, name);
  }
  // Two that carry the same: the busier day decides.
  const tie = fieldOf(FIELDS.sample);
  tie.herd.forEach((h, i) => Object.assign(h, { count: i < 2 ? 50 : 9, days: [{ count: i === 1 ? 30 : 8 }] }));
  assert.equal(newRound(tie).herd.findIndex((a) => a.prize), 1);
});

test("somebody who never moves still gets something soon, and never much", () => {
  for (const [name, raw] of Object.entries(FIELDS)) {
    const field = fieldOf(raw);
    for (const { x } of newRound(field).herd) {
      const round = newRound(field);
      round.ship.x = x;
      const { t } = run(round, { aim: x, beam: true }, (r) => r.taken > 0, 10);
      assert.ok(t < 8, `${name}: ${t.toFixed(1)} s over ${x}`);
      run(round, { aim: x, beam: true }, (r) => r.phase === "over", 80);
      assert.ok(percent(round) < 30, `${name}: ${percent(round)}% over ${x}`);
    }
  }
});

test("the ship outruns the dog, less so at the end", () => {
  const chase = (time) => { const r = lone({ dog: 100 }); r.phase = "play"; r.time = time; r.ship.x = 800; for (let i = 0; i < 120; i++) step(r, { aim: 800, beam: true }, DT); return r.dog.v; };
  assert.ok(Math.abs(chase(40) - RULES.run) < 2);
  assert.ok(chase(9) > chase(40) * 1.2 && chase(9) < RULES.speed / 2);
});

test("time runs out, but what is already on its way still counts", () => {
  const round = lone({ others: [700] });
  Object.assign(round, { phase: "play", time: 0.8 });
  const held = run(round, { aim: 400, beam: true }, (r) => r.phase === "over");
  assert.equal(round.time, 0);
  assert.equal(round.taken, 5);
  assert.deepEqual(held.types.filter((t) => ["time", "taken", "over"].includes(t)), ["time", "taken", "over"]);
  const late = lone();
  Object.assign(late, { phase: "play", time: 0.02 });
  run(late, { aim: 400, beam: true }, (r) => r.phase === "over");
  assert.equal(late.taken, 0, "nothing new after the bell");
  const dropped = lone();
  Object.assign(dropped, { phase: "play", time: 0.8 });
  run(dropped, (r) => ({ aim: 400, beam: r.time > 0 }), (r) => r.phase === "over");
  assert.equal(dropped.taken, 0);
});

test("whatever is in the air when a round ends still comes down", () => {
  const round = lone();
  Object.assign(round, { phase: "play", time: 0.8 });
  run(round, (r) => ({ aim: 400, beam: r.time > 0 }), (r) => r.phase === "over");
  assert.equal(round.herd[0].state, "fall");
  Object.assign(round.dog, { mood: "leap", t: RULES.crouch + 0.1 });
  for (let i = 0; i < 120; i++) step(round, { aim: 100, beam: true }, DT);
  assert.deepEqual([round.herd[0].state, round.herd[0].alt, round.dog.mood, round.dog.v], ["graze", 0, "run", 0]);
  assert.equal(round.taken, 0);
});

test("one finger flies and beams", () => {
  const round = lone({ others: [500] });
  assert.equal(animalAt(round, 415), 400);
  assert.equal(animalAt(round, 450), 450);
  round.ship.x = 100;
  assert.equal(thumb(round, 400, false), false, "not on the way there");
  assert.equal(thumb(round, 110, false), true);
  assert.equal(thumb(round, 140, true), true, "a small move keeps the beam on");
  assert.equal(thumb(round, 140, false), false);
  assert.equal(thumb(round, 200, true), false, "a big one is a new trip");
  let on = false;
  const { t } = run(round, (r) => ({ aim: 400, beam: (on = thumb(r, 400, on)) }), (r) => r.herd[0].state === "gone");
  assert.ok(t < 3, `one touch from 300 units away takes ${t.toFixed(1)} s`);
});

test("a careless round takes about a third of the year, a practised one most of it", (t) => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const all = { masher: [], careless: [], practised: [] };
  const waits = { masher: [], careless: [], practised: [] };
  for (const name of ["sample", "dense", "one wild day"]) {
    const field = fieldOf(FIELDS[name]);
    for (const [who, pilot] of Object.entries({ masher, careless, practised })) {
      const rounds = seeds.map((seed) => play(field, pilot(seed)));
      const scores = rounds.map(percent);
      all[who].push(...scores);
      waits[who].push(...rounds.map((r) => r.wait));
      t.diagnostic(`${name.padEnd(13)}${who.padEnd(10)} ${scores.sort((a, b) => a - b).join(" ")}  bites ${(rounds.reduce((s, r) => s + r.stats.bitten, 0) / seeds.length).toFixed(1)}, near misses ${(rounds.reduce((s, r) => s + r.stats.close, 0) / seeds.length).toFixed(1)}`);
    }
  }
  assert.ok(middle(all.careless) >= 22 && middle(all.careless) <= 45, `careless: ${middle(all.careless)}%`);
  assert.ok(middle(all.practised) >= 70 && middle(all.practised) <= 90, `practised: ${middle(all.practised)}%`);
  for (const [who, list] of Object.entries(all)) t.diagnostic(`${who}: ${middle(list)}% in the middle, and at most ${middle(waits[who]).toFixed(1)} s without taking anything`);
  assert.ok(middle(waits.careless) < 15, "somebody new goes too long with nothing to show for it");
  assert.ok(middle(all.masher) < middle(all.careless), "leaning on the keys must not pay");
  assert.ok(Math.max(...all.masher, ...all.careless) < 100, "nobody takes everything by accident");
});

test("a hundred per cent means everything", () => {
  const round = newRound(fieldOf(FIELDS.dense));
  round.taken = round.field.total - 1;
  assert.equal(percent(round), 99);
  assert.notEqual(rank(round), rank({ ...round, taken: round.field.total }));
  for (const place of ["farm", "sky"]) for (const taken of [0, 1, round.field.total]) assert.match(rank({ ...round, taken }, place), /^[A-Z].*\.$/);
  assert.ok(climb(6) > climb(0));
});
