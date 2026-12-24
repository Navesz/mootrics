import { SITE, fieldUrl } from "./install.js";
import { SANS } from "./panels/chrome.js";
import { fitText, pixelText, rect, textWidth, toPixelText } from "./pixel.js";
import { emWidth, esc, round, thousands } from "./util.js";

/** What people pass on: a still of a field, framed so it says whose it is and where it came from. */
const W = 1200;
const EDGE = 50;
/** The shape X, LinkedIn and Discord show without cropping. */
const SHORTEST = 630;
/** Pixels of the file per unit. At this size a square of the pasture is five by five and stays a square. */
export const CARD_SCALE = 2;
export const ADDRESS = "navesz.github.io/mootrics";

// --- dares: a score somebody sends along with a field ------------------------------------------
// A score in an address can be made up. So the page repeats it as their word, and never as a record.

/** The field with the score to beat on it. A round without a catch sends the game alone, because nobody can be dared to beat nothing. */
export function challengeUrl(login, look, score, base = SITE) {
  const url = new URL(fieldUrl(login, { theme: look.theme, animal: look.animal }, base));
  if (score) url.searchParams.set("beat", score);
  else url.searchParams.set("play", "1");
  return url.href;
}
/** The score in an address, or 0 when there is none that makes sense. */
export const dareIn = (params) => (/^\d{1,7}$/.test(params.get("beat") ?? "") ? Number(params.get("beat")) : 0);

/** The same score once the field is known. More than there is to steal is not a score. */
export const fairDare = (score, total) => (score <= total ? score : 0);

const haul = (n) => `${thousands(n)} ${n === 1 ? "contribution" : "contributions"}`;
export const boast = (score, whose) => (score ? `I stole ${haul(score)} from ${whose}. Beat me:` : `I came back from ${whose} with nothing. Your turn:`);

/** What a page says to somebody who was dared, in two parts. Until the field is here (`total` is 0) nothing is said about the number. */
export function dareLines(score, whose, total) {
  if (!total) return [`A friend dares you to rob ${whose}.`, "Beat their score."];
  if (score === total) return [`A friend says they took everything from ${whose}.`, "Match it."];
  return [`A friend says they stole ${haul(score)} from ${whose}.`, "Take more."];
}

/** How a round went next to the score that was sent. There is nothing above everything, so there a tie is as good as it gets. */
export function verdict(score, beat, total) {
  const all = beat === total;
  if (score > beat) return `You beat the ${thousands(beat)} you were sent.`;
  if (score === beat) return all ? "You matched it, and nobody can take more." : `The same ${thousands(beat)} you were sent. One more wins.`;
  return `${thousands(beat - score + (all ? 0 : 1))} short of ${all ? "matching" : "beating"} the ${thousands(beat)} you were sent.`;
}

/** The picture somebody with reduced motion gets, which is also the one a still should show. */
export const still = (svg) => svg.replace("@media (prefers-reduced-motion:reduce){*{animation:none!important}}", "*{animation:none!important}");

/** One centred line, in the pixel font or, for a theme that has none of its pixels, in the reader's own. */
function words(t, text, y, px, fill) {
  if (t.grass) return pixelText(text, W / 2, y, { px, fill, anchor: "middle" });
  const size = round(Math.min(px * 7, (W - EDGE * 2) / emWidth(text, { bold: true })), 1);
  return `<text x="${W / 2}" y="${round(y + px * 5, 1)}" text-anchor="middle" font-family="${SANS}" font-size="${size}" font-weight="700" fill="${fill}">${esc(text)}</text>`;
}

/**
 * The frame around one or more pictures, as an SVG, and where each of them goes. `sizes` are
 * [width, height] pairs, stacked in the order given and all made as wide as the frame allows.
 */
export function card({ theme: t, title, line, call, sizes }) {
  const wide = W - EDGE * 2;
  const px = [10, 9, 8, 7, 6, 5, 4].find((size) => textWidth(toPixelText(title), size) <= wide) ?? 3;
  const slots = [];
  let y = 148;
  for (const [w, h] of sizes) {
    slots.push({ x: EDGE, y, w: wide, h: round((h * wide) / w, 1) });
    y = round(y + slots.at(-1).h + 20, 1);
  }
  const height = Math.max(SHORTEST, Math.ceil(y + 82));
  // A single wide picture leaves room below it. The words at the foot sit in the middle of what is left.
  const foot = Math.round((y - 20 + height) / 2) - 8;
  const both = `${call} ${ADDRESS}`.toUpperCase();
  const start = (W - textWidth(both, 3)) / 2;
  const last = t.grass
    ? pixelText(call.toUpperCase(), start, foot, { px: 3, fill: t.muted }) + pixelText(ADDRESS, start + textWidth(both, 3), foot, { px: 3, fill: t.text, anchor: "end" })
    : words(t, `${call} ${ADDRESS}`, foot, 3.4, t.text);
  return {
    width: W, height, slots,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" shape-rendering="crispEdges">` +
      `<path fill="${t.ui}" d="${rect(0, 0, W, height)}"/>` +
      words(t, t.grass ? fitText(title, wide, px) : title, 40 + (10 - px) * 2.5, px, t.accent) + words(t, t.grass ? line.toUpperCase() : line, 108, 3, t.muted) + last + `</svg>`,
  };
}
