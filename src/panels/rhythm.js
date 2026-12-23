import { P, pixelText, rect, sprite, textWidth } from "../pixel.js";
import { MINI_UFO } from "../sprites.js";
import { mix, monthTicks, round, thousands } from "../util.js";
import { panel } from "./chrome.js";

const BLOCK = 8;
const ROWS = 14;
/** One huge week would flatten the rest; the axis labels come from the same curve, so they stay true. */
const CURVE = 0.6;

export function renderRhythm({ theme: t, model, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const weeks = model.weeks.slice(phone ? -26 : -53).map((w) => ({
    firstDay: w.firstDay,
    total: w.days.reduce((sum, d) => sum + (d?.count ?? 0), 0),
  }));
  const left = phone ? 54 : 56;
  const pitch = Math.floor((W - left - 16) / weeks.length);
  const barW = Math.min(12, pitch - 2);
  const top = 72;
  const base = top + ROWS * BLOCK;
  const max = Math.max(...weeks.map((w) => w.total), 1);
  const blocks = (v) => (v <= 0 ? 0 : Math.max(1, Math.round((v / max) ** CURVE * ROWS)));
  const valueAt = (row) => Math.round(max * (row / ROWS) ** (1 / CURVE));

  // One path per height, so 700 blocks stay a few hundred bytes each.
  const rows = Array.from({ length: ROWS }, () => "");
  let empty = "";
  weeks.forEach((w, i) => {
    const x = left + i * pitch;
    const n = blocks(w.total);
    if (n === 0) empty += rect(x, base - P, barW, P);
    for (let r = 0; r < n; r++) rows[r] += rect(x, base - (r + 1) * BLOCK, barW, BLOCK - P);
  });
  const ramp = (r) => {
    const k = (r / (ROWS - 1)) * 3;
    const i = Math.min(2, Math.floor(k));
    return mix(t.grass[i + 1], t.grass[i + 2], k - i);
  };
  const bars = rows
    .map((d, r) => d && `<path class="up" style="animation-delay:${round(r * 0.07 - 3)}s" fill="${ramp(r)}" d="${d}"/>`)
    .join("");

  const axis = (max === 1 ? [] : [ROWS / 2, ROWS]).filter((r) => max >= 4 || r === ROWS).map((r) => {
    const y = base - r * BLOCK;
    let dashes = "";
    for (let x = left; x < W - 16; x += 12) dashes += rect(x, y, 4, P);
    return `<path fill="${t.uiLine}" d="${dashes}"/>${pixelText(thousands(valueAt(r)), left - 8, y - 4, { fill: t.muted, anchor: "end" })}`;
  }).join("");

  const peak = weeks.reduce((best, w, i) => (w.total > weeks[best].total ? i : best), 0);
  const px = left + peak * pitch + barW / 2;
  const py = base - blocks(weeks[peak].total) * BLOCK;
  const flag = `BEST WEEK ${thousands(weeks[peak].total)}`;
  const fw = textWidth(flag);
  const side = px + 24 + fw > W - 14 ? -1 : 1;
  const marker = weeks[peak].total === 0 ? "" :
    `<g transform="translate(${round(px)} ${py - 20})"><g class="hover">${sprite(MINI_UFO, {
      G: t.glass, A: t.alien, H: t.hullLight, M: t.hull, D: t.hullShade, L: t.beam, 1: t.light1, 2: t.light2,
    }, { x: -16, y: -8 })}</g></g>` +
    pixelText(flag, px + side * 24, py - 24, { fill: t.text, anchor: side === 1 ? "start" : "end" });

  const bare = weeks[peak].total === 0
    ? pixelText("NOTHING PLANTED YET", W / 2, base - 60, { fill: t.muted, anchor: "middle" }) : "";
  const months = monthTicks(weeks)
    .map(({ month, col }) => pixelText(month, left + col * pitch, base + 8, { fill: t.muted })).join("");

  // Only flattering-or-neutral facts: a "0 day streak" tells a visitor nothing but bad news.
  const s = model.stats;
  const facts = [
    [thousands(model.total), "IN A YEAR"],
    [`${model.activeDays}`, phone ? "ACTIVE" : "ACTIVE DAYS"],
    [`${model.longest}D`, phone ? "STREAK" : "BEST STREAK"],
    s.pullRequests > 0 && [thousands(s.pullRequests), "PULL REQS"],
    s.commits > 0 && [thousands(s.commits), "COMMITS"],
    s.reviews > 0 && [thousands(s.reviews), "REVIEWS"],
  ].filter(Boolean).slice(0, phone ? 3 : 6);
  const fy = base + 34;
  const slot = (W - 28) / facts.length;
  const stats = `<path fill="${t.uiLine}" d="${rect(14, fy - 8, W - 28, P)}"/>` + facts.map(([value, name], i) =>
    pixelText(value, 14 + i * slot, fy + 4, { fill: i === 0 ? t.accent : t.text, px: 3 }) +
    pixelText(name, 14 + i * slot, fy + 26, { fill: t.muted })).join("");

  return panel({
    t, W, H: fy + 48, title: phone ? "26 WEEKS" : "52 WEEKS OF WORK",
    note: `${thousands(Math.round(weeks.reduce((a, w) => a + w.total, 0) / weeks.length))} A WEEK`,
    label: `${model.login}'s weekly contributions`,
    summary: `${thousands(model.total)} contributions in the last year on ${model.activeDays} active days. Best week: ${weeks[peak].total}.`,
    css: "@keyframes up{0%,84%,100%{opacity:1}92%{opacity:.45}}.up{animation:up 5s linear infinite}" +
      "@keyframes hover{0%,49%{transform:translateY(0)}50%,100%{transform:translateY(-2px)}}.hover{animation:hover 1s linear infinite}",
    body: `${axis}${bare}<path fill="${t.uiLine}" d="${rect(left, base, W - left - 16, P)}${empty}"/>${bars}${marker}${months}${stats}`,
  });
}
