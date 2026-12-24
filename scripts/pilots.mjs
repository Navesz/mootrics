// Scripted players for the game in the playground. The tests fly them to check the difficulty, and clip.mjs films one.
import { RULES } from "../src/game.js";
import { clamp, mulberry32 } from "../src/util.js";

/** Lets go of everything `lag` seconds late, the way a hand does. */
function delayed(lag, dt) {
  const queue = [];
  return (value) => { queue.push(value); return queue.length > lag / dt ? queue.shift() : queue[0]; };
}

/** Goes to something nearby, holds on until it is over one way or the other, and never looks at the dog. */
export function careless(seed, dt = 1 / 120) {
  const rand = mulberry32(seed);
  let goal = null;
  let held = 0;
  let rest = 0;
  return (round) => {
    const { ship, herd } = round;
    if (rest > 0) { rest -= dt; return { aim: ship.x, beam: false }; }
    const empty = held > 0.5 && !herd.some((a) => a.state === "up");
    if (goal === null || ship.jam > 0 || empty) {
      if (goal !== null) rest = 0.3 + rand() * 0.5;
      const from = ship.jam > 0 ? 110 : 0;
      const near = herd.filter((a) => a.state !== "gone" && Math.abs(a.x - ship.x) >= from).sort((a, b) => Math.abs(a.x - ship.x) - Math.abs(b.x - ship.x));
      const pick = near[Math.floor(rand() * 4)] ?? near[0];
      goal = pick ? pick.x + (rand() - 0.5) * 44 : null;
      held = 0;
      return { aim: ship.x, beam: false };
    }
    if (Math.abs(goal - ship.x) < 14) held += dt;
    return { aim: goal, beam: held > 0 };
  };
}

/** Someone who has played a few rounds: guesses what is worth the trip, watches the dog and lets go in time. Slow by a human fifth of a second. */
export function practised(seed, dt = 1 / 120) {
  const rand = mulberry32(seed);
  const hand = delayed(0.2, dt);
  let goal = null;
  let miss = 0;
  let think = 0;
  const plan = ({ ship, herd, dog, time }) => {
    const free = herd.filter((a) => a.state === "graze");
    let best = null;
    for (const a of free) {
      const with_ = free.filter((b) => Math.abs(b.x - a.x) < RULES.hold - 6);
      const worth = with_.reduce((sum, b) => sum + b.count, 0);
      const mass = Math.max(...with_.map((b) => b.mass));
      const pull = RULES.lift / (1 + RULES.crowd * (with_.length - 1));
      const fly = Math.abs(a.x - ship.x) / 380 + 0.25;
      const safe = 0.24 + Math.sqrt((2 * RULES.reach * mass) / pull);
      const lift = 0.24 + Math.sqrt((2 * (RULES.sky + a.row * 16) * mass) / pull);
      if (fly + safe > time) continue;
      const away = Math.abs(a.x - dog.x) - RULES.gap;
      const slack = away / (RULES.run * (time < RULES.hurry ? RULES.awake : 1)) - safe + (dog.mood === "proud" ? RULES.proud - dog.t : 0);
      // Nobody can read the numbers off the grass, only that it is greener here than there.
      const score = (0.5 + rand()) * (worth / (fly + lift)) * (slack > 0.1 ? 1 : slack > -0.15 ? 0.5 : 0.08);
      if (!best || score > best.score) best = { a, x: with_.reduce((sum, b) => sum + b.x, 0) / with_.length, score };
    }
    return best;
  };
  return (round) => {
    const { ship, herd, dog } = round;
    const up = herd.filter((a) => a.state === "up");
    if (up.length) {
      const low = Math.min(...up.map((a) => a.alt));
      const close = Math.abs(dog.x - ship.x) < RULES.gap + 26;
      if (low > RULES.reach + 10) {
        // Out of the dog's reach: drift towards the next one while these finish.
        const next = plan(round);
        const pull = next ? clamp(next.x - ship.x, -60, 60) : 0;
        goal = null;
        return hand({ aim: ship.x + pull * 0.4, beam: true });
      }
      if (close && low < 26 && dog.mood === "run") { goal = null; return hand({ aim: ship.x + Math.sign(ship.x - dog.x || 1) * 200, beam: false }); }
      return hand({ aim: goal ? goal.x + miss : ship.x, beam: true });
    }
    if (!goal || goal.a.state !== "graze" || ship.jam > 0) { goal = plan(round); miss = (rand() - 0.5) * 30; think = 0.15 + rand() * 0.4; }
    think -= dt;
    if (!goal || think > 0) return hand({ aim: ship.x, beam: false });
    return hand({ aim: goal.x + miss, beam: Math.abs(goal.x + miss - ship.x) < 12 });
  };
}

/** Someone who leans on the keys. */
export function masher(seed, dt = 1 / 120) {
  const rand = mulberry32(seed);
  let left = 0;
  let now = { steer: 0, beam: false };
  return () => {
    left -= dt;
    if (left <= 0) { left = 0.2 + rand() * 0.9; now = { steer: Math.floor(rand() * 3) - 1, beam: rand() > 0.35 }; }
    return now;
  };
}
