import { capitals, clip, contrast, emWidth, esc, hashString, isCursive, mix, monthTicks, mulberry32, readable, reading, round, thousands, wrap } from "../util.js";
import { SANS, pickName } from "./chrome.js";

/**
 * The look mootrics grew out of: smooth lines, system fonts and a quiet sky full of
 * instruments. It draws the same model as the pasture and shares none of its pixels.
 */
const MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";
const MONO_FONT = { mono: true };
const GOLDEN = 2.399963229728653;

/** Small print. Nothing goes below 11px, because a README shows these images a little smaller than drawn. */
function mono(text, x, y, { size = 11, fill, anchor, spacing = 0, weight } = {}) {
  return `<text x="${round(x, 1)}" y="${round(y, 1)}" font-family="${MONO}" font-size="${size}" fill="${fill}"` +
    `${anchor ? ` text-anchor="${anchor}"` : ""}${spacing ? ` letter-spacing="${spacing}"` : ""}${weight ? ` font-weight="${weight}"` : ""}>${esc(text)}</text>`;
}
const monoWidth = (text, size = 11, spacing = 0) => emWidth(text, MONO_FONT) * size + [...text].length * spacing;
const line = (x1, y1, x2, y2, stroke, more = "") => `<path d="M${round(x1, 1)} ${round(y1, 1)}L${round(x2, 1)} ${round(y2, 1)}" stroke="${stroke}" ${more}/>`;

/** Numbers over their names, spread along one row with hairlines in between. */
function readings(t, facts, xs, y, { size = 20 } = {}) {
  return facts.map(([value, name, fill], i) =>
    (i ? line(xs[i] - 14, y - size + 2, xs[i] - 14, y + 17, t.uiLine) : "") +
    mono(value, xs[i], y, { size, weight: 700, fill: fill ?? t.text }) +
    mono(name, xs[i], y + 17, { spacing: 0.8, fill: t.faint })).join("");
}

function frame({ t, W, H, label, summary, defs = "", css = "", body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t s">
<title id="t">${esc(label)}</title><desc id="s">${esc(summary)}</desc>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset=".55" stop-color="${t.ui}"/><stop offset="1" stop-color="${t.sky[2]}"/></linearGradient><clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>${defs}</defs>
<style>${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<g clip-path="url(#frame)"><rect width="${W}" height="${H}" fill="url(#bg)"/>${body}</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="${t.uiLine}"/>
</svg>`;
}

const ago = (iso, now) => {
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86400000));
  if (days < 2) return days ? "1 day ago" : "today";
  if (days < 60) return `${days} days ago`;
  return days < 730 ? `${Math.floor(days / 30.4)} months ago` : `${Math.floor(days / 365)} years ago`;
};

// --- stars: who you are, with every repository as a star -----------------------

/** A sunflower lattice fills the disc evenly for 1 repository or 20. */
function place(repos, sky, seed) {
  const rand = mulberry32(seed);
  const top = Math.max(...repos.map((r) => r.score), 0.0001);
  return repos.map((repo, i) => {
    const reach = sky.r * Math.sqrt((i + 0.5) / repos.length) + (rand() - 0.5) * 12;
    const angle = i * GOLDEN + (seed % 628) / 100 + (rand() - 0.5) * 0.25;
    const norm = repo.score / top;
    return {
      ...repo, norm,
      x: round(sky.x + Math.cos(angle) * reach, 1), y: round(sky.y + Math.sin(angle) * reach * 0.92, 1),
      r: round(2 + norm * 4.2, 1), delay: round(rand() * 4.4, 1),
    };
  });
}

/** Joins every star to its two nearest neighbours. */
function link(stars) {
  const edges = new Map();
  stars.forEach((a, i) => {
    stars.map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 }))
      .filter((n) => n.j !== i).sort((p, q) => p.d - q.d).slice(0, 2)
      .forEach(({ j }) => edges.set([i, j].sort((p, q) => p - q).join(), [a, stars[j]]));
  });
  return [...edges.values()];
}

/** The far stars, kept away from the words: one of them next to a number reads as a full stop. Three brightnesses at three phases: nine paths instead of 150 animated circles. */
function dust(t, W, H, keep, seed) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const groups = Array.from({ length: 9 }, () => "");
  for (let i = 0; i < (W * H) / 1900; i++) {
    const x = round(rand() * W, 1);
    const y = round(rand() * H, 1);
    if (!keep(x, y)) continue;
    const tier = rand() < 0.55 ? 0 : rand() < 0.75 ? 1 : 2;
    groups[tier * 3 + Math.floor(rand() * 3)] += `M${x} ${y}h0`;
  }
  return groups.map((d, i) => d &&
    `<path class="tw${Math.floor(i / 3)}" style="animation-delay:-${round((i % 3) * 2.3 + i * 0.4, 1)}s" stroke="${t.star}" stroke-width="${[1.2, 1.7, 2.3][Math.floor(i / 3)]}" stroke-linecap="round" d="${d}"/>`).join("");
}

function renderHero({ theme: t, model, options, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const left = phone ? 24 : 48;
  const room = phone ? W - 48 : 500;
  const seed = hashString(model.login.toLowerCase());
  const pace = (s) => round(s / options.speed, 1);

  // Words first: how much room they take decides where everything else goes.
  const headline = options.headline || "Every star here is a repository. The bright ones are alive.";
  const wide = phone ? room : 520;
  // One point smaller beats leaving a single word alone on a second line.
  const type = emWidth(headline) * 16 > wide && emWidth(headline) * 15 <= wide ? 15 : 16;
  const about = wrap(headline, wide / type);
  const name = pickName(options.title, model.name, model.login);
  const title = capitals(name);
  const spacing = isCursive(title) ? 0 : 0.05;
  const width = (s) => emWidth(s, { bold: true }) + [...s].length * spacing;
  const size = Math.floor(Math.min(phone || about.length > 1 ? 56 : 70, Math.max(20, room / width(title))));
  let word = title;
  while (width(word) * size > room && [...word].length > 1) word = `${[...word.replace(/\u2026$/, "")].slice(0, -1).join("").trimEnd()}\u2026`;
  const base = (phone ? 60 : 72) + size * 0.84;
  const languages = model.languages.filter((l) => l.name !== "Other").slice(0, 5).map((l) => l.name).join(" \u00b7 ");
  const stack = clip(options.subline || languages, room / 12.5, MONO_FONT);
  // Latin capitals stand on the line. Most other scripts reach below it, so the rule makes room.
  let y = base + (/[^\p{Script=Latin}\P{L}]/u.test(title) ? Math.max(14, Math.round(size * 0.3)) : 14);
  const words = [
    `<rect x="${left}" y="${phone ? 31 : 36}" width="3" height="12" fill="${t.accent}" class="blink"/>`,
    mono(phone ? "SELF-RENDERING PROFILE" : "SELF-RENDERING PROFILE \u2014 REDRAWN FROM LIVE DATA", left + 12, phone ? 41 : 46, { spacing: 2, fill: t.muted }),
    `<text x="${left - (size > 40 ? 2 : 0)}" y="${round(base, 1)}" font-family="${SANS}" font-size="${size}" font-weight="800" letter-spacing="${round(size * spacing, 1)}" fill="url(#ink)"${reading(word)}>${esc(word)}</text>`,
    `<rect x="${left}" y="${round(y, 1)}" width="${round(Math.min(room, width(word) * size + 18))}" height="2" fill="url(#rule)"/>`,
    ...about.map((l, i) => `<text x="${left}" y="${round(y + 28 + i * 21, 1)}" font-family="${SANS}" font-size="${type}" font-weight="500" fill="${t.text}"${reading(l)}>${esc(l)}</text>`),
  ];
  y += 28 + (about.length - 1) * 21;
  if (stack) words.push(mono(stack, left, y += 23, { size: 12.5, fill: t.muted }));

  const facts = [
    [thousands(model.total), "CONTRIBUTIONS", t.accent],
    [thousands(model.repoCount), phone ? "REPOS" : "PUBLIC REPOS"],
    model.languageCount > 0 && [thousands(model.languageCount), "LANGUAGES"],
    model.longest > 1 && [`${model.longest}d`, "BEST STREAK"],
  ].filter(Boolean);
  const fy = phone ? y + 46 : 246;
  words.push(phone
    ? readings(t, facts.filter((f) => f[1] !== "LANGUAGES"), [left, left + 150, left + 236], fy, { size: 22 })
    : readings(t, facts, [left, left + 134, left + 258, left + 362], fy));

  const sky = phone ? { x: W / 2, y: fy + 142, r: 92 } : { x: 700, y: 136, r: 104 };
  const H = phone ? Math.round(sky.y + 142) : 308;
  const stars = place(model.repos.slice(0, phone ? 14 : 20), sky, seed);
  const color = (n) => (n > 0.66 ? mix(t.accent, t.accent2, (n - 0.66) / 0.34) : mix(t.accent3, t.accent, n / 0.66));

  const rings = [0.39, 0.7, 1.02].map((k, i) =>
    `<g transform="translate(${sky.x} ${sky.y})" opacity="${[0.9, 0.7, 0.5][i]}"><ellipse class="turn" style="animation-duration:${pace(90 + i * 55)}s${i % 2 ? ";animation-direction:reverse" : ""}" rx="${round(sky.r * k, 1)}" ry="${round(sky.r * k * 0.92, 1)}" fill="none" stroke="${t.uiLine}" stroke-dasharray="1.5 8"/></g>`).join("");
  const edges = link(stars).map(([a, b], i) =>
    line(a.x, a.y, b.x, b.y, t.accent, `stroke-width=".8" class="flow" style="animation-delay:-${round((i * 0.7) % 6, 1)}s"`)).join("");
  const nodes = stars.map((s, i) => {
    const c = color(s.norm);
    const ping = i < 3 ? `<circle class="ping" style="animation-delay:-${round(0.9 + i * 1.1, 1)}s" r="24" fill="none" stroke="${c}" vector-effect="non-scaling-stroke"/>` : "";
    return `<g transform="translate(${s.x} ${s.y})">${ping}<g class="node" style="animation-delay:-${s.delay}s"><circle r="${round(s.r * 3.4, 1)}" fill="${c}" opacity=".13"/><circle r="${s.r}" fill="${c}"/></g></g>`;
  }).join("");

  // The callout points at whatever was pushed last, wherever that star happens to be.
  const latest = stars.reduce((best, s) => (!best || s.pushedAt > best.pushedAt ? s : best), null);
  const callY = phone ? H - 24 : 263;
  let call = "";
  if (latest) {
    const when = ` \u00b7 ${ago(latest.pushedAt, model.now)}`;
    const name = clip(latest.name, (phone ? 190 : 170) / 11.5, MONO_FONT);
    const total = monoWidth(`last signal ${name}${when}`, 11.5);
    const x0 = phone ? (W - total) / 2 : W - 32 - total;
    const drop = latest.x < x0 - 12 ? `V${callY - 4}H${round(x0 - 8, 1)}` : latest.x > x0 + total + 12 ? `V${callY - 4}H${round(x0 + total + 8, 1)}` : `V${callY - 15}`;
    call = `<path d="M${latest.x} ${latest.y + 12}${drop}" fill="none" stroke="${t.accent}" stroke-width=".8" opacity=".45"/>` +
      `<g transform="translate(${latest.x} ${latest.y})"><circle class="turn" style="animation-duration:${pace(14)}s" r="11.5" fill="none" stroke="${t.accent}" stroke-dasharray="4 4"/></g>` +
      `<text x="${round(x0, 1)}" y="${callY}" font-family="${MONO}" font-size="11.5" fill="${t.muted}">last signal <tspan fill="${t.accent}">${esc(name)}</tspan><tspan fill="${t.faint}">${when}</tspan></text>`;
  } else call = mono("no public repositories yet", sky.x, sky.y + 4, { size: 12, anchor: "middle", fill: t.muted });

  const corners = [[16, 16, 1, 1], [W - 16, 16, -1, 1], [16, H - 16, 1, -1], [W - 16, H - 16, -1, -1]]
    .map(([x, cy, sx, sy]) => `M${x} ${cy + sy * 14}V${cy}H${x + sx * 14}`).join("");
  const footer = phone ? "" : line(left, 277, W - left, 277, t.uiLine) +
    `<circle cx="${left + 3}" cy="291" r="3" fill="${t.accent3}" class="blink"/>` +
    mono(`${stars.length < model.repoCount ? `${stars.length} of ` : ""}${thousands(model.repoCount)} ${model.repoCount === 1 ? "repository" : "repositories"} mapped \u00b7 ${model.today}`, left + 13, 295, { fill: t.faint }) +
    mono("NO SERVER \u00b7 NO TRACKERS", W - left, 295, { anchor: "end", spacing: 1, fill: t.faint });

  // The same twinkle that reads as a galaxy on black reads as dirt on paper.
  const dim = (v) => round(v * (t.id === "dark" ? 1 : 0.42));
  const twinkle = [[0.08, 0.2, 0.34], [0.14, 0.34, 0.6], [0.24, 0.55, 0.9]].map(([lo, mid, hi], i) =>
    `@keyframes tw${i}{0%,100%{opacity:${dim(lo)}}50%{opacity:${dim(hi)}}}.tw${i}{opacity:${dim(mid)};animation:tw${i} ${pace(4.5 + i * 1.3)}s ease-in-out infinite}`).join("");

  return frame({
    t, W, H,
    label: `${name}: public repositories as a constellation`,
    summary: `${thousands(model.total)} contributions in the last year, ${model.repoCount} public repositories. Brightest: ${model.repos.slice(0, 5).map((r) => r.name).join(", ") || "none yet"}.`,
    defs: `<radialGradient id="halo" gradientUnits="userSpaceOnUse" cx="${sky.x}" cy="${round(sky.y)}" r="${sky.r * 2.6}"><stop offset="0" stop-color="${t.accent}" stop-opacity=".16"/><stop offset=".55" stop-color="${t.accent2}" stop-opacity=".06"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.text}"/><stop offset="1" stop-color="${mix(t.text, t.ui, 0.32)}"/></linearGradient>` +
      `<linearGradient id="rule"><stop offset="0" stop-color="${t.accent}" stop-opacity=".6"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="sweep"><stop offset="0" stop-color="${t.accent}" stop-opacity="0"/><stop offset=".5" stop-color="${t.accent}" stop-opacity=".05"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></linearGradient>`,
    css: twinkle +
      `@keyframes node{0%,100%{opacity:.78}50%{opacity:1}}.node{animation:node ${pace(4.4)}s ease-in-out infinite}` +
      `@keyframes flow{0%,100%{opacity:.12}50%{opacity:.36}}.flow{opacity:.24;animation:flow ${pace(6)}s ease-in-out infinite}` +
      `@keyframes blink{0%,60%{opacity:1}61%,100%{opacity:.2}}.blink{animation:blink ${pace(1.8)}s linear infinite}` +
      `@keyframes turn{to{transform:rotate(360deg)}}.turn{animation:turn 90s linear infinite}` +
      `@keyframes ping{0%{transform:scale(.2);opacity:.7}100%{transform:scale(1);opacity:0}}.ping{opacity:0;animation:ping ${pace(3.4)}s ease-out infinite}` +
      `@keyframes sweep{0%{transform:translateX(-170px)}100%{transform:translateX(${W}px)}}.sweep{animation:sweep ${pace(12)}s linear -${pace(5)}s infinite}`,
    body: `<rect width="${W}" height="${H}" fill="url(#halo)"/>${dust(t, W, H, phone ? (x, dy) => dy > fy + 30 && dy < H - 42 : (x, dy) => x > 560 && dy < 246, seed)}${rings}${edges}${nodes}${call}` +
      `<rect class="sweep" width="170" height="${H}" fill="url(#sweep)"/><path d="${corners}" fill="none" stroke="${t.accent}" stroke-width="1.2" opacity=".45"/>${words.join("")}${footer}`,
  });
}

// --- rhythm: the year as a signal ---------------------------------------------

/** Catmull-Rom turned into cubic curves, kept above the floor: nobody has a negative week. */
function smooth(points, floor) {
  let d = `M${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    d += `C${[p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y].map((v, k) => round(k % 2 ? Math.min(floor, v) : v, 1)).join(" ")}`;
  }
  return d;
}

function renderPulse({ theme: t, model, options, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const left = phone ? 24 : 48;
  const right = W - left;
  const top = phone ? 78 : 76;
  const base = top + 96;
  const pace = (s) => round(s / options.speed, 1);
  const weeks = model.weeks.slice(phone ? -26 : -53)
    .map((w) => ({ firstDay: w.firstDay, total: w.days.reduce((sum, d) => sum + (d?.count ?? 0), 0) }));
  const max = Math.max(...weeks.map((w) => w.total), 1);
  // One burst week would flatten the rest. The axis labels come from the same curve, so they stay true.
  const CURVE = 0.6;
  const height = (v) => (v <= 0 ? 0 : (v / max) ** CURVE * (base - top));
  const x0 = left + (max >= 4 ? 8 + thousands(max).length * 6.7 : 0);
  const pitch = (right - x0) / weeks.length;
  const barW = round(pitch - (phone ? 4 : 3.2), 1);
  const at = (i) => round(x0 + i * pitch, 1);

  // A signal crosses the year in five seconds, then the panel rests until the loop comes round.
  const [CROSSING, LOOP] = [5, 11];
  const crossed = round((CROSSING / LOOP) * 100, 1);
  const points = weeks.map((w, i) => ({ x: round(x0 + i * pitch + barW / 2, 1), y: round(base - height(w.total), 1) }));
  // The light moves along the line, so it takes longer over a peak. The bars wait for it.
  const travelled = [0];
  for (let i = 1; i < points.length; i++) travelled.push(travelled[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const bars = weeks.map((w, i) => {
    const h = w.total ? Math.max(3, height(w.total)) : 1.5;
    return `<rect class="bar" style="animation-delay:${round((travelled[i] / (travelled.at(-1) || 1)) * CROSSING / options.speed)}s" x="${at(i)}" y="${round(base - h, 1)}" width="${barW}" height="${round(h, 1)}" rx="${Math.min(3, round(h / 2, 1))}" fill="${w.total ? "url(#bars)" : t.uiLine}"/>`;
  }).join("");
  const curve = smooth(points, base);

  const axis = (max >= 4 ? [0.5, 1] : []).map((k) => {
    const y = base - (base - top) * k;
    return line(x0, y, right, y, t.grid, 'stroke-dasharray="2 6"') +
      mono(thousands(Math.round(max * k ** (1 / CURVE))), x0 - 8, y + 4, { anchor: "end", fill: t.faint });
  }).join("");

  const peak = weeks.reduce((best, w, i) => (w.total > weeks[best].total ? i : best), 0);
  const [px, py] = [round(x0 + peak * pitch + barW / 2, 1), round(base - height(weeks[peak].total), 1)];
  const flag = `best week ${thousands(weeks[peak].total)}`;
  const side = px + 12 + monoWidth(flag, 11.5) > right ? -1 : 1;
  const marker = weeks[peak].total === 0 ? mono("no signal yet", (x0 + right) / 2, base - 44, { size: 12, anchor: "middle", fill: t.muted }) :
    `<circle cx="${px}" cy="${py}" r="3.2" fill="${t.accent2}"/><circle class="glow" cx="${px}" cy="${py}" r="7.5" fill="none" stroke="${t.accent2}"/>` +
    `<text x="${px + side * 12}" y="${py - 10}"${side < 0 ? ' text-anchor="end"' : ""} font-family="${MONO}" font-size="11.5" fill="${t.muted}">best week <tspan fill="${t.accent2}" font-weight="700">${thousands(weeks[peak].total)}</tspan></text>`;
  const months = monthTicks(weeks).map(({ month, col }) =>
    mono(month[0] + month.slice(1).toLowerCase(), at(col), base + 18, { fill: t.faint })).join("");

  const s = model.stats;
  const facts = [
    [thousands(model.total), phone ? "IN A YEAR" : "TOTAL IN A YEAR", t.accent],
    s.commits > 0 && [thousands(s.commits), "COMMITS"],
    s.pullRequests > 0 && [thousands(s.pullRequests), phone ? "PULL REQS" : "PULL REQUESTS"],
    !phone && s.reviews > 0 && [thousands(s.reviews), "REVIEWS"],
    !phone && s.issues > 0 && !(s.reviews > 0) && [thousands(s.issues), "ISSUES"],
    [thousands(model.activeDays), "ACTIVE DAYS"],
    model.longest > 1 && [`${model.longest}d`, "BEST STREAK", t.accent3],
  ].filter(Boolean).slice(0, phone ? 3 : 6);
  const slot = (right - left) / facts.length;
  const fy = base + 62;
  const average = Math.round(weeks.reduce((a, w) => a + w.total, 0) / weeks.length);

  return frame({
    t, W, H: fy + 34,
    label: `${model.login}'s weekly contributions`,
    summary: `${thousands(model.total)} contributions in the last year on ${model.activeDays} active days. Best week: ${weeks[peak].total}.`,
    defs: `<linearGradient id="bars" gradientUnits="userSpaceOnUse" x1="0" y1="${base}" x2="0" y2="${top}"><stop offset="0" stop-color="${t.accent3}"/><stop offset=".55" stop-color="${t.accent}"/><stop offset="1" stop-color="${t.accent2}"/></linearGradient>`,
    // Each bar dips as the signal passes and is whole at rest, so the first frame is already the full chart.
    css: `@keyframes bar{0%,9%,100%{transform:scaleY(1)}3%{transform:scaleY(.62)}}.bar{transform-box:fill-box;transform-origin:50% 100%;animation:bar ${pace(LOOP)}s ease-in-out infinite}` +
      `@keyframes run{0%{stroke-dashoffset:40}${crossed}%,100%{stroke-dashoffset:-1000}}.run{animation:run ${pace(LOOP)}s linear infinite}` +
      `@keyframes glow{0%,100%{opacity:.35}50%{opacity:1}}.glow{animation:glow ${pace(2.4)}s ease-in-out infinite}`,
    body: mono(phone ? "RHYTHM \u2014 26 WEEKS" : "CONTRIBUTION RHYTHM \u2014 52 WEEKS", left, 36, { spacing: 2, fill: t.muted }) +
      mono(`${thousands(average)}${phone ? "/WEEK" : " A WEEK"}`, right, 36, { spacing: 1, anchor: "end", fill: t.faint }) +
      `${axis}${line(x0, base, right, base, t.uiLine)}${bars}<path d="${curve}" fill="none" stroke="${t.text}" stroke-width="1.4" stroke-linecap="round" opacity=".45"/>` +
      `<path class="run" d="${curve}" pathLength="1000" stroke-dasharray="40 2000" stroke-dashoffset="40" fill="none" stroke="${t.accent}" stroke-width="2.4"/>` +
      `${marker}${months}${line(left, base + 32, right, base + 32, t.uiLine)}${readings(t, facts, facts.map((_, i) => left + i * slot), fy)}`,
  });
}

// --- herd: languages as a spectrum ----------------------------------------------

function renderSpectrum({ theme: t, model, options, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const left = phone ? 24 : 48;
  const room = W - left * 2;
  const [barY, barH] = [54, 28];
  const spare = [t.accent, t.accent2, t.accent3, "#f59e0b", "#f472b6", "#38bdf8", "#94a3b8"];
  const langs = model.languages.map((l, i) => ({ ...l, color: readable(l.color ?? spare[i % spare.length], t.ui, t.id === "dark" ? 2 : 1.25), pct: l.share >= 0.001 ? `${(l.share * 100).toFixed(1)}%` : "0.1%" }));

  // Slivers get two pixels so they exist, and the rest shares what is left.
  const wide = langs.map((l) => Math.max(2, l.share * room));
  const fit = room / Math.max(1, wide.reduce((a, b) => a + b, 0));
  let x = left;
  const bar = langs.map((l, i) => {
    const w = wide[i] * fit;
    const ink = contrast("#08101f", l.color) > contrast("#ffffff", l.color) ? "#08101f" : "#ffffff";
    const out = `<rect x="${round(x, 1)}" y="${barY}" width="${round(Math.max(1.5, w - 2), 1)}" height="${barH}" fill="${l.color}"/>` +
      (w > 58 ? mono(l.pct, x + (w - 2) / 2, barY + 18, { anchor: "middle", weight: 700, fill: ink }) : "");
    x += w;
    return out;
  }).join("");

  // One row when everything fits, spread out; as many as it takes when it does not.
  const size = 11.5;
  const entries = langs.map((l) => {
    const name = clip(l.name, (phone ? 116 : 220) / size, MONO_FONT);
    return { ...l, name, w: 24 + monoWidth(name + l.pct, size) };
  });
  const loose = (room - entries.reduce((sum, e) => sum + e.w, 0)) / Math.max(1, entries.length - 1);
  const gap = loose >= 14 ? Math.min(30, loose) : 22;
  let [lx, ly] = [left, barY + barH + 34];
  const legend = entries.map((e, i) => {
    if (phone ? i > 0 && i % 2 === 0 : lx + e.w > left + room + 1) { lx = left; ly += 22; }
    const out = `<circle cx="${round(lx + 4, 1)}" cy="${ly - 4}" r="4" fill="${e.color}"/>` +
      `<text x="${round(lx + 16, 1)}" y="${ly}" font-family="${MONO}" font-size="${size}" fill="${t.text}">${esc(e.name)}<tspan dx="8" fill="${t.faint}">${e.pct}</tspan></text>`;
    lx += phone ? room / 2 + 6 : e.w + gap;
    return out;
  }).join("");
  const fy = ly + 24;
  const main = langs[0];

  return frame({
    t, W, H: fy + 32,
    label: `${model.login}'s most used languages`,
    summary: langs.length ? langs.map((l) => `${l.name} ${l.pct}`).join(", ") + ", measured in bytes across public repositories." : "No public code yet.",
    defs: `<clipPath id="pill"><rect x="${left}" y="${barY}" width="${room}" height="${barH}" rx="${barH / 2}"/></clipPath>` +
      `<linearGradient id="sheen"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
    css: `@keyframes sheen{0%{transform:translateX(${left - 130}px)}45%,100%{transform:translateX(${left + room}px)}}.sheen{transform:translateX(${left + room}px);animation:sheen ${round(7 / options.speed, 1)}s ease-in-out infinite}`,
    body: mono(phone ? "LANGUAGE SPECTRUM" : "LANGUAGE SPECTRUM \u2014 BY BYTES OF CODE", left, 36, { spacing: 2, fill: t.muted }) +
      mono(`${model.languageCount} ${phone ? "IN TOTAL" : model.languageCount === 1 ? "LANGUAGE" : "LANGUAGES"}`, left + room, 36, { spacing: 1, anchor: "end", fill: t.faint }) +
      `<rect x="${left}" y="${barY}" width="${room}" height="${barH}" rx="${barH / 2}" fill="${t.sky[2]}" stroke="${t.uiLine}"/>` +
      `<g clip-path="url(#pill)">${bar}${main ? `<rect class="sheen" y="${barY}" width="130" height="${barH}" fill="url(#sheen)"/>` : ""}</g>` +
      (main ? legend : mono("no public code yet", W / 2, ly, { size: 12, anchor: "middle", fill: t.muted })) +
      line(left, fy - 8, left + room, fy - 8, t.uiLine) +
      mono(`across ${thousands(model.repoCount)} public ${model.repoCount === 1 ? "repository" : "repositories"}`, left, fy + 12, { fill: t.faint }) +
      (main && !phone ? mono(`PRIMARY \u00b7 ${main.name.toUpperCase()}`, left + room, fy + 12, { spacing: 1, anchor: "end", fill: t.faint }) : ""),
  });
}

export const OBSERVATORY = { stars: renderHero, rhythm: renderPulse, herd: renderSpectrum };
