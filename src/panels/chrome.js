import { P, fitText, pixelText, rect, spells, textWidth, toPixelText } from "../pixel.js";
import { capitals, clamp, clip, emWidth, esc, isCursive, reading } from "../util.js";

export const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const BOLD = { bold: true };
/** Letters and signs that are blank by design. A profile name is made of them when somebody wants to show none. */
const BLANK = /[\u115f\u1160\u3164\uffa0\u2800]/g;
/** The first of these that puts any ink on the page. */
export const pickName = (...names) => names.map((n) => String(n ?? "").replace(BLANK, " ").trim()).find((n) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(n)) ?? "?";

/**
 * Somebody's name in a slot `room` wide, at the largest pixel size that fits. When the pixel font
 * cannot spell all of it, the whole name is set in the reader's own font with capitals as tall
 * as the pixels would be. `tall` is how far down it reaches, with room for what hangs below the line.
 */
export function nameplate(name, x, y, { room, sizes = [P], fill }) {
  if (spells(name)) {
    const whole = toPixelText(name);
    const px = sizes.find((size) => textWidth(whole, size) <= room) ?? sizes.at(-1);
    return { tall: 5 * px, svg: pixelText(fitText(whole, room, px), x, y, { px, fill }) };
  }
  const word = capitals(name);
  // Arabic has no capitals and looks smaller than its font size says.
  const em = isCursive(word) ? 1.2 : 1;
  const size = Math.floor(clamp(room / emWidth(word, BOLD), sizes.at(-1) * 6 * em, sizes[0] * 7 * em));
  const cap = Math.round(size * 0.72);
  return {
    tall: cap + Math.round(size * 0.14),
    svg: `<text x="${x}" y="${y + cap}" font-family="${SANS}" font-size="${size}" font-weight="700" fill="${fill}"${reading(word)}>${esc(clip(word, room / size, BOLD))}</text>`,
  };
}

/** The frame every data panel shares: one title bar, one border, one reduced-motion rule. */
export function panel({ t, W, H, title, note = "", label, summary, css = "", defs = "", body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t s" shape-rendering="crispEdges">
<title id="t">${esc(label)}</title><desc id="s">${esc(summary)}</desc>
<defs>${defs}</defs>
<style>${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<rect width="${W}" height="${H}" fill="${t.ui}"/>
${body}
<path fill="${t.uiLine}" d="${rect(0, 28, W, P)}"/>${pixelText(title, 14, 10, { fill: t.accent })}${note ? pixelText(note, W - 14, 10, { fill: t.muted, anchor: "end" }) : ""}
<path fill="${t.uiLine}" d="${rect(0, 0, W, P)}${rect(0, H - P, W, P)}${rect(0, 0, P, H)}${rect(W - P, 0, P, H)}"/>
</svg>`;
}
