/** Deterministic PRNG: the same person on the same data always gets the same field. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const esc = (value) =>
  String(value)
    // Control characters are illegal in XML 1.0 even when escaped, and one of them
    // in a bio or repo name would turn the whole image into a broken icon.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const round = (n, digits = 2) => Number(n.toFixed(digits));
export const lerp = (a, b, t) => a + (b - a) * t;
export const thousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

export function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return `#${ca
    .map((v, i) => clamp(Math.round(lerp(v, cb[i], t)), 0, 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Pulls a colour toward white or black until it reads on the given background. */
export function readable(hex, background, ratio = 3) {
  const target = luminance(background) > 0.4 ? "#000000" : "#ffffff";
  let out = hex;
  for (let i = 0; i < 20 && contrast(out, background) < ratio; i++) out = mix(out, target, 0.12);
  return out;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const monthOf = (date) => MONTHS[Number(date.slice(5, 7)) - 1];
export const dayLabel = (date) => `${monthOf(date)} ${Number(date.slice(8, 10))}`;

/** One label per month, dropping a sliver of a first month that would collide with the next. */
export function monthTicks(weeks, minGap = 3) {
  const ticks = [];
  weeks.forEach((week, col) => {
    const month = monthOf(week.firstDay);
    if (ticks.at(-1)?.month !== month) ticks.push({ month, col });
  });
  return ticks.filter((t, i) => (ticks[i + 1]?.col ?? weeks.length) - t.col >= minGap);
}

/** Letters outside plain Latin that are as wide as an M: two ligatures, a Greek capital and nine Cyrillic letters. */
const WIDE = /[ÆŒ\u039c\u041cЖФШЩЫЮЉЊжфшщыюљњ]/;

/**
 * Text in the reader's own font cannot be measured here, so this errs on the wide side.
 * Widths are in ems: multiply by the font size.
 */
export function emWidth(text, { bold = false, mono = false } = {}) {
  let sum = 0;
  for (const ch of String(text)) {
    if (/[\p{Mn}\p{Cf}]/u.test(ch)) continue;
    // Indic scripts, Thai and Georgian run wider than Latin, and some of their vowels take room of their own.
    if (/[\u0900-\u10ff]/.test(ch)) sum += 0.75 * (bold ? 1.16 : 1);
    else if (ch === "\ufdfd") sum += 6.5; // a whole sentence in one character
    else if (ch.codePointAt(0) >= 0x1100) sum += ch.codePointAt(0) > 0xffff ? 1.4 : 1.05;
    else if (mono) sum += 0.61;
    else sum += (WIDE.test(ch) ? 0.95 : /[MW@%mw]/.test(ch) ? 0.92 : /[ilIjtf.,:;'|!()[\] ]/.test(ch) ? 0.34 : /\p{Lu}/u.test(ch) ? 0.68 : 0.56) * (bold ? 1.16 : 1);
  }
  return sum;
}

/** Capitals for display. Greek loses its accents, as Greek capitals do, and Georgian stays as it is because few fonts have its capitals. */
export const capitals = (text) => String(text).replace(/\P{Script=Georgian}+/gu, (run) => run.toLocaleUpperCase("el"));

/** Letters that join up, where any space added between them breaks the word. */
export const isCursive = (text) => /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Mongolian}]/u.test(text);

/**
 * Attributes that pin the left edge of a line to its x, whichever way it is read.
 * Without them the ellipsis of a shortened Arabic name lands in front of it.
 */
export const reading = (text) =>
  /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u.test(text) ? ' direction="rtl" text-anchor="end"' : "";

/** Cuts with an ellipsis once the text is wider than `room` ems. */
export function clip(text, room, font) {
  if (emWidth(text, font) <= room) return String(text);
  const chars = [...String(text)];
  while (chars.length > 1 && emWidth(`${chars.join("")}\u2026`, font) > room) chars.pop();
  return `${chars.join("").trimEnd()}\u2026`;
}

/** At most two lines of `room` ems each. */
export function wrap(text, room, font) {
  const lines = [""];
  const words = String(text).trim().split(/\s+/);
  while (words.length) {
    // Japanese has no spaces to break at, and neither does a very long word.
    if (!lines.at(-1) && lines.length === 1 && emWidth(words[0], font) > room) {
      const chars = [...words.shift()];
      let n = chars.length;
      while (n > 1 && emWidth(chars.slice(0, n).join(""), font) > room) n--;
      words.unshift(chars.slice(0, n).join(""), chars.slice(n).join(""));
    }
    const next = `${lines.at(-1)} ${words[0]}`.trim();
    if (lines.at(-1) && emWidth(next, font) > room) {
      if (lines.length === 2) { lines[1] = clip(`${lines[1]} ${words.join(" ")}`, room, font); break; }
      lines.push("");
      continue;
    }
    lines[lines.length - 1] = next;
    words.shift();
  }
  return lines.map((line) => clip(line, room, font));
}
