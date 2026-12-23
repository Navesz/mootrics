import { monthOf } from "./util.js";

/**
 * GitHub shades each day against your single biggest one, so one wild day leaves the
 * rest of the year nearly bare. "even" ranks the active days instead and gives each
 * shade a quarter of them; "github" keeps the levels exactly as the site shows them.
 */
function withLevels(days, shading) {
  if (shading === "github" && days.every((d) => Number.isInteger(d.level))) return days;
  const active = days.map((d) => d.count).filter(Boolean).sort((a, b) => a - b);
  const q = (p) => active[Math.floor((active.length - 1) * p)] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  return days.map((d) => ({ ...d, level: d.count === 0 ? 0 : 1 + cuts.filter((c) => d.count > c).length }));
}

const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** No calendar at all is drawn as a year in which nothing happened yet. */
const blankYear = (now) => {
  const last = Math.floor(now / 86400000);
  const span = 52 * 7 + new Date(last * 86400000).getUTCDay();
  return Array.from({ length: span + 1 }, (_, i) => ({
    date: new Date((last - span + i) * 86400000).toISOString().slice(0, 10), count: 0, level: 0,
  }));
};

/** Groups days into Sunday-first weeks, leaving holes in the first and last one. */
function toWeeks(days) {
  const weeks = [];
  for (const day of days) {
    const row = weekday(day.date);
    if (weeks.length === 0 || row === 0) weeks.push({ firstDay: day.date, days: Array(7).fill(null) });
    weeks.at(-1).days[row] = day;
  }
  return weeks;
}

export function streaks(days) {
  let longest = 0;
  let run = 0;
  for (const day of days) {
    run = day.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Today may simply not have happened yet in the user's timezone.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let current = 0;
  while (i >= 0 && days[i].count > 0) { current++; i--; }
  return { current, longest };
}

function languageShares(languages, limit = 6) {
  const total = languages.reduce((sum, l) => sum + l.size, 0);
  if (total === 0) return [];
  const sorted = [...languages].sort((a, b) => b.size - a.size);
  const list = sorted.slice(0, limit).map((l) => ({ ...l, share: l.size / total }));
  const rest = sorted.slice(limit).reduce((sum, l) => sum + l.size, 0);
  if (rest > 0) list.push({ name: "Other", color: "#9aa0ae", size: rest, share: rest / total });
  return list;
}

/** Recent pushes dominate; size and stars break ties. Drives how bright a star is. */
export function repoScore(repo, now) {
  const age = Math.max(0, (now - new Date(repo.pushedAt).getTime()) / 86400000);
  return Math.exp(-age / 120) * 0.6 + (Math.log10((repo.size ?? 0) + 1) / 7) * 0.2 +
    Math.min(1, Math.log10((repo.stars ?? 0) + 1) / 4) * 0.2;
}

/** Everything the panels need, computed once from whichever source supplied the raw data. */
export function buildModel(raw, { now = Date.now(), exclude = [], shading = "even" } = {}) {
  const skip = new Set([raw.login, ...exclude].map((n) => n.toLowerCase()));
  const days = withLevels(raw.days.length ? raw.days.map((d) => ({ ...d })) : blankYear(now), shading);
  const repos = raw.repos
    .filter((r) => !skip.has(r.name.toLowerCase()))
    .map((r) => ({ ...r, score: repoScore(r, now) }))
    .sort((a, b) => b.score - a.score);
  const byLanguage = new Map();
  for (const repo of repos) {
    for (const lang of repo.languages ?? []) {
      const entry = byLanguage.get(lang.name) ?? { name: lang.name, color: lang.color, size: 0 };
      entry.size += lang.size;
      byLanguage.set(lang.name, entry);
    }
  }
  const total = raw.total ?? days.reduce((sum, d) => sum + d.count, 0);
  const best = days.reduce((a, b) => (b.count > (a?.count ?? 0) ? b : a), null);
  return {
    login: raw.login,
    name: raw.name || raw.login,
    today: days.at(-1)?.date ?? new Date(now).toISOString().slice(0, 10),
    now,
    days,
    weeks: toWeeks(days),
    total,
    best,
    bestMonth: best ? monthOf(best.date) : null,
    activeDays: days.filter((d) => d.count > 0).length,
    ...streaks(days),
    stats: raw.stats ?? {},
    repos,
    // Past the paging limit the totals are a floor, and the panel says so.
    repoCount: Math.max(repos.length, (raw.stats?.publicRepos ?? 0) - (raw.repos.length - repos.length)),
    capped: (raw.stats?.publicRepos ?? 0) > raw.repos.length,
    languages: languageShares([...byLanguage.values()]),
    languageCount: byLanguage.size,
  };
}
