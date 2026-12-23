import { P, fitText, pixelText, rect, textWidth, toPixelText } from "../pixel.js";
import { clamp, esc, hashString, mix, mulberry32, round, thousands } from "../util.js";
import { SANS, panel } from "./chrome.js";

const GOLDEN = 2.399963229728653;

/** A sunflower lattice fills the sky evenly for 1 repository or 24. */
function place(repos, cx, cy, rx, ry, seed) {
  const rand = mulberry32(seed);
  const top = Math.max(...repos.map((r) => r.score), 0.0001);
  return repos.map((repo, i) => {
    const d = Math.sqrt((i + 0.5) / repos.length);
    const a = i * GOLDEN + (seed % 628) / 100 + (rand() - 0.5) * 0.3;
    return {
      ...repo,
      x: Math.round((cx + Math.cos(a) * d * rx) / P) * P,
      y: Math.round((cy + Math.sin(a) * d * ry) / P) * P,
      size: 1 + Math.round((repo.score / top) * 3),
      delay: round(rand() * 4, 1),
    };
  });
}

/** Minimum spanning tree: every star joined once, no crossings worth noticing. */
function link(stars) {
  const inside = stars.slice(0, 1);
  const outside = stars.slice(1);
  const edges = [];
  while (outside.length) {
    let best = null;
    for (const a of inside) for (const [j, b] of outside.entries()) {
      const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (!best || d < best.d) best = { d, a, b, j };
    }
    edges.push([best.a, best.b]);
    inside.push(...outside.splice(best.j, 1));
  }
  return edges;
}

const spark = (x, y, n) => rect(x - P, y - P, P * 2, P * 2) +
  (n > 1 ? rect(x - P / 2 - n * P, y - P / 2, n * P * 2 + P, P) + rect(x - P / 2, y - P / 2 - n * P, P, n * P * 2 + P) : "") +
  (n > 2 ? rect(x - P * 2, y - P * 2, P * 4, P * 4) : "");

const wrap = (text, max) => {
  const lines = [""];
  for (const word of String(text).split(/\s+/)) {
    if ((`${lines.at(-1)} ${word}`).trim().length > max && lines.at(-1)) lines.push("");
    lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim();
  }
  if (lines.length > 2) lines[1] = `${lines[1].slice(0, max - 1).trimEnd()}\u2026`;
  return lines.slice(0, 2);
};

export function renderStars({ theme: t, model, options, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const H = phone ? 408 : 260;
  const seed = hashString(model.login);
  const rand = mulberry32(seed);
  const repos = model.repos.slice(0, phone ? 16 : 24);
  const [cx, cy, rx, ry] = phone ? [W / 2, 294, 168, 84] : [668, 146, 160, 88];
  const stars = repos.length ? place(repos, cx, cy, rx, ry, seed) : [];

  let dust = ["", ""];
  for (let i = 0; i < W * H / 2600; i++) {
    const x = Math.floor((rand() * W) / P) * P;
    const y = 32 + Math.floor((rand() * (H - 36)) / P) * P;
    // Keep the specks out from under the words.
    if (phone ? y < 184 : x < 440) continue;
    dust[i % 2] += rect(x, y, P, P);
  }
  const tint = (s, i) => (i < 3 ? t.accent2 : s.size > 2 ? t.accent : ink);
  const ink = t.id === "dark" ? t.star : t.muted;
  const lines = link(stars).map(([a, b]) => `M${a.x} ${a.y}L${b.x} ${b.y}`).join("");
  const nodes = stars.map((s, i) =>
    `<g class="pulse" style="animation-delay:-${s.delay}s"><path fill="${tint(s, i)}" d="${spark(s.x, s.y, s.size)}"/></g>`).join("");

  // Names for the brightest few, skipping any that would sit on another name or star.
  const taken = [];
  let names = "";
  for (const [i, s] of stars.slice(0, 8).entries()) {
    if (taken.length === (phone ? 4 : 5)) break;
    const text = fitText(s.name, 150);
    const w = textWidth(text);
    if (!w) continue;
    const spots = [[s.x - w / 2, s.y + 12], [s.x - w / 2, s.y - 24], [s.x + 14, s.y - 5], [s.x - 14 - w, s.y - 5]];
    const spot = spots
      .map(([x, y]) => [clamp(x, phone ? 10 : 460, W - 10 - w), clamp(y, 36, H - 18)])
      .find(([x, y]) => taken.every((b) => x > b[0] + b[2] + 6 || x + w + 6 < b[0] || y > b[1] + 14 || y + 14 < b[1]) &&
        stars.every((o) => o.x < x - 6 || o.x > x + w + 6 || o.y < y - 6 || o.y > y + 16));
    if (!spot) continue;
    taken.push([...spot, w]);
    names += `<path fill="${t.ui}" opacity=".8" d="${rect(spot[0] - 4, spot[1] - 4, w + 8, 18)}"/>` + pixelText(text, ...spot, { fill: tint(s, i) });
  }

  const title = toPixelText(options.title || model.name) || toPixelText(model.login) || "?";
  const room = phone ? W - 40 : 400;
  const px = [8, 6, 5, 4, 3].find((size) => textWidth(title, size) <= room) ?? 3;
  const word = fitText(title, room, px);
  const ty = phone ? 50 : 62;
  const about = wrap(options.headline || "Every star is a repo. The bright ones are alive.", phone ? 48 : 50);
  const text = about.map((line, i) =>
    `<text x="20" y="${ty + 5 * px + 26 + i * 21}" font-family="${SANS}" font-size="16" fill="${t.text}">${esc(line)}</text>`).join("");
  const latest = [...model.repos].sort((a, b) => (a.pushedAt < b.pushedAt ? 1 : -1))[0];
  const starCount = model.repos.reduce((sum, r) => sum + (r.stars ?? 0), 0);
  const facts = [
    [thousands(model.repoCount), "REPOS"],
    [thousands(model.languageCount), "LANGUAGES"],
    starCount > 0 && [thousands(starCount) + (model.capped ? "+" : ""), "STARS"],
  ].filter(Boolean);
  const fy = phone ? ty + 5 * px + 66 : H - 58;
  const stats = facts.map(([v, n], i) =>
    pixelText(v, 20 + i * (phone ? 130 : 128), fy, { px: 3, fill: i === 0 ? t.accent : t.text }) +
    pixelText(n, 20 + i * (phone ? 130 : 128), fy + 22, { fill: t.muted })).join("");

  return panel({
    t, W, H, title: "THE SKY", note: latest ? fitText(`LAST SEEN ${latest.name}`, phone ? 260 : 380) : "NO REPOS YET",
    label: `${options.title || model.name}: public repositories as a constellation`,
    summary: `${model.repoCount} public repositories. Brightest: ${model.repos.slice(0, 5).map((r) => r.name).join(", ") || "none yet"}.`,
    css: "@keyframes pulse{0%,100%{opacity:.6}50%{opacity:1}}.pulse{animation:pulse 4s ease-in-out infinite}.d1{animation-duration:6s}",
    body: `<rect y="30" width="${W}" height="${H - 30}" fill="${mix(t.ui, t.sky[1], t.id === "dark" ? 0.55 : 0.25)}"/>` +
      dust.map((d, i) => `<path class="pulse d${i}" fill="${ink}" opacity=".5" d="${d}"/>`).join("") +
      `<path d="${lines}" fill="none" stroke="${t.muted}" stroke-width="1.5" opacity=".45" shape-rendering="auto"/>${nodes}${names}` +
      pixelText(word, 20, ty, { px, fill: t.text }) + text + stats,
  });
}
