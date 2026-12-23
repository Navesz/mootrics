import { mulberry32 } from "./util.js";

/** A made-up year for previews: no token, no network, always the same. */
export function sampleProfile({ login = "octofarmer", seed = 7, end = "2026-12-20" } = {}) {
  const rand = mulberry32(seed);
  const last = new Date(`${end}T00:00:00Z`).getTime();
  const span = 52 * 7 + new Date(last).getUTCDay();
  const days = [];
  for (let i = span; i >= 0; i--) {
    const at = new Date(last - i * 86400000);
    const season = 0.5 + 0.5 * Math.sin((span - i) / 34 + 0.6);
    const weekend = [0, 6].includes(at.getUTCDay()) ? 0.35 : 1;
    const on = rand() < 0.28 + season * 0.62 * weekend;
    const burst = rand() > 0.965 ? 14 + rand() * 22 : 0;
    days.push({ date: at.toISOString().slice(0, 10), count: on ? Math.round(1 + rand() ** 2 * 13 * season * weekend + burst) : 0 });
  }
  const repo = (name, ago, stars, languages) => ({
    name, stars, pushedAt: new Date(last - ago * 86400000).toISOString(),
    size: languages.reduce((s, l) => s + l[1], 0),
    languages: languages.map(([n, size, color]) => ({ name: n, size, color })),
  });
  const ts = "#3178c6", py = "#3572A5", rs = "#dea584", go = "#00ADD8", css = "#663399", sh = "#89e051", js = "#f1e05a";
  return {
    login, name: "Octo Farmer", days,
    stats: { commits: 812, pullRequests: 143, reviews: 96, issues: 41, publicRepos: 12 },
    repos: [
      repo("tractor", 1, 412, [["TypeScript", 420000, ts], ["CSS", 38000, css]]),
      repo("silo-db", 4, 96, [["Rust", 310000, rs], ["Shell", 9000, sh]]),
      repo("crop-circles", 12, 58, [["Python", 190000, py]]),
      repo("haystack-search", 30, 33, [["Go", 150000, go]]),
      repo("windmill-ci", 44, 21, [["TypeScript", 90000, ts], ["Shell", 15000, sh]]),
      repo("fence", 61, 12, [["JavaScript", 80000, js]]),
      repo("scarecrow", 75, 9, [["TypeScript", 60000, ts]]),
      repo("barn-door", 110, 7, [["Go", 42000, go]]),
      repo("milk-route", 150, 4, [["Python", 38000, py]]),
      repo("hoofprint", 190, 3, [["Rust", 30000, rs]]),
      repo("cowsay-again", 240, 2, [["Shell", 12000, sh]]),
      repo("dotfiles", 300, 1, [["Shell", 8000, sh]]),
    ],
  };
}
