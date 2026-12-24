import { round } from "./util.js";

/** Every sprite in the scene shares one pixel size. Mixing sizes is what makes pixel art look fake. */
export const P = 2;

/** Turns rows of characters into one path per colour, merging horizontal runs. */
export function sprite(rows, palette, { px = P, x = 0, y = 0 } = {}) {
  const byColor = new Map();
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; ) {
      const key = row[c];
      let end = c + 1;
      while (end < row.length && row[end] === key) end++;
      const fill = palette[key];
      if (fill) {
        const w = (end - c) * px;
        const d = `M${round(x + c * px)} ${round(y + r * px)}h${w}v${px}h-${w}z`;
        byColor.set(fill, (byColor.get(fill) ?? "") + d);
      }
      c = end;
    }
  });
  return [...byColor].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join("");
}

export const rect = (x, y, w, h) => `M${round(x)} ${round(y)}h${round(w)}v${round(h)}h-${round(w)}z`;

/** 5x5 capitals drawn for this project, so text renders the same on every machine. */
const GLYPHS = {
  A: ".###.#...######...##...#", B: "####.#...#####.#...#####.", C: ".#####....#....#.....####",
  D: "####.#...##...##...#####.", E: "######....####.#....#####", F: "######....####.#....#....",
  G: ".#####....#..###...#.####", H: "#...##...#######...##...#", I: "#####..#....#....#..#####",
  J: "..###...#....#.#..#..##..", K: "#...##..#.###..#..#.#...#", L: "#....#....#....#....#####",
  M: "#...###.###.#.##...##...#", N: "#...###..##.#.##..###...#", O: ".###.#...##...##...#.###.",
  P: "####.#...#####.#....#....", Q: ".###.#...##.#.##..#..##.#", R: "####.#...#####.#..#.#...#",
  S: ".#####.....###.....#####.", T: "#####..#....#....#....#..", U: "#...##...##...##...#.###.",
  V: "#...##...##...#.#.#...#..", W: "#...##...##.#.###.###...#", X: "#...#.#.#...#...#.#.#...#",
  Y: "#...#.#.#...#....#....#..", Z: "#####...#...#...#...#####",
  0: ".###.#..###.#.###..#.###.", 1: "..#...##....#....#...###.", 2: "####.....#.###.#....#####",
  3: "####.....#.###.....#####.", 4: "#..#.#..#.#####...#....#.", 5: "######....####.....#####.",
  6: ".###.#....####.#...#.###.", 7: "#####....#...#...#....#..", 8: ".###.#...#.###.#...#.###.",
  9: ".###.#...#.####....#.###.",
};
GLYPHS.A = ".###.#...#######...##...#";
/** Narrow glyphs: [width, rows]. */
const NARROW = {
  " ": [3, "..............."], "!": [1, "###.#"], ".": [1, "....#"], ",": [2, ".......##."],
  ":": [1, ".#.#."], "'": [1, "##..."], "-": [3, "......###......"], "+": [3, "....#.###.#...."],
  "/": [3, "..#..#.#.#..#.."], "(": [2, ".##.#.#..#"], ")": [2, "#..#.#.##."], "%": [3, "#.#..#.#.#..#.#"],
  "?": [4, "###....#.##......#.."], "_": [4, "................####"], "#": [5, ".#.#.#####.#.#.#####.#.#."],
  "&": [5, ".##..#....#.#.##..#..##.#"], "@": [5, ".###.#.###.#.###....####."], "*": [3, "#.#.#.#.#......"],
  "=": [3, "...###...###..."], "\u00b7": [1, "..#.."], "|": [1, "#####"], "\u2026": [5, "....................#.#.#"],
  '"': [3, "#.##.#........."], "$": [5, ".#####.#...###...#.#####."], ";": [2, "...#...##."], "~": [5, "......#...#.#.#...#......"],
  "<": [3, "..#.#.#...#...#"], ">": [3, "#...#...#.#.#.."], "[": [2, "###.#.#.##"], "]": [2, "##.#.#.###"], "\\": [3, "#..#...#...#..#"],
  "^": [3, ".#.#.#........."], "`": [2, "#..#......"], "{": [3, ".##.#.#...#..##"], "}": [3, "##..#...#.#.##."],
};

const glyph = (ch) => {
  if (GLYPHS[ch]) return [5, GLYPHS[ch]];
  return NARROW[ch] ?? null;
};

/** Letters Unicode does not split into a base and an accent, and the punctuation word processors swap in. */
const SAME = {
  "Ł": "L", "Ø": "O", "Æ": "AE", "Œ": "OE", "Đ": "D", "Ð": "D", "Þ": "TH", "ẞ": "SS", "Ħ": "H", "Ŧ": "T",
  "\u2018": "'", "\u2019": "'", "\u02bb": "'", "\u02bc": "'", "\u201c": '"', "\u201d": '"', "\u00ab": '"', "\u00bb": '"',
  "\u2010": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2212": "-", "\u2022": "\u00b7", "\u2044": "/", "\u00d7": "X",
};

/** Capitals without accents. NFKD would turn an ellipsis into three dots, and a trade mark into two letters of the name. */
const fold = (text) => [...String(text ?? "").replace(/[^\u2026\u2120\u2122]+/g, (s) => s.normalize("NFKD")).replace(/\p{Mark}/gu, "").toUpperCase()]
  .map((ch) => SAME[ch] ?? ch).join("");

/** Folds accents and drops what the font cannot draw, so "Zoë 🐄" becomes "ZOE". Ask `spells` first when it is a name. */
export function toPixelText(text) {
  return [...fold(text).replace(/\s+/g, " ")].filter((ch) => glyph(ch)).join("").replace(/ +/g, " ").trim();
}

/**
 * Whether the font has every letter and digit of a text. Half a name is worse than another font.
 * A currency or maths sign that touches a letter is standing in for one. Any other sign is an ornament.
 */
export function spells(text) {
  const chars = [...fold(text)];
  const lost = (ch, i) => !glyph(ch) && (/[\p{L}\p{N}]/u.test(ch) ||
    (/[\p{Sc}\p{Sm}]/u.test(ch) && /[\p{L}\p{N}]/u.test(`${chars[i - 1] ?? ""}${chars[i + 1] ?? ""}`)));
  return toPixelText(text) !== "" && !chars.some(lost);
}

export function textWidth(text, px = P) {
  const w = [...text].reduce((sum, ch) => sum + (glyph(ch)?.[0] ?? 0) + 1, 0);
  return Math.max(0, w - 1) * px;
}

/** Cuts with an ellipsis so any login fits its slot. */
export function fitText(text, maxWidth, px = P) {
  let out = toPixelText(text);
  if (textWidth(out, px) <= maxWidth) return out;
  while (out.length > 1 && textWidth(`${out}\u2026`, px) > maxWidth) out = out.slice(0, -1).replace(/[\s.\-_]+$/, "");
  return `${out}\u2026`;
}

/** The strokes of a text as one path, for an SVG or a canvas. */
export function textPath(text, x, y, { px = P, anchor = "start" } = {}) {
  const clean = toPixelText(text);
  const width = textWidth(clean, px);
  let cursor = anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
  cursor = Math.round(cursor);
  let d = "";
  for (const ch of clean) {
    const [w, bits] = glyph(ch);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < w; ) {
        if (bits[r * w + c] !== "#") { c++; continue; }
        let end = c + 1;
        while (end < w && bits[r * w + end] === "#") end++;
        d += rect(cursor + c * px, y + r * px, (end - c) * px, px);
        c = end;
      }
    }
    cursor += (w + 1) * px;
  }
  return d;
}

export function pixelText(text, x, y, { px = P, fill = "#fff", anchor = "start", shadow = null } = {}) {
  const d = textPath(text, x, y, { px, anchor });
  const back = shadow ? `<path fill="${shadow}" d="${d}" transform="translate(${px} ${px})"/>` : "";
  return `${back}<path fill="${fill}" d="${d}"/>`;
}

export const _font = { GLYPHS, NARROW };
