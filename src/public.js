/** The colours GitHub gives the languages people use most. The public API names a language without its colour. */
const LANG = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Java: "#b07219", Go: "#00ADD8", Rust: "#dea584", C: "#555555", "C++": "#f34b7d", "C#": "#178600", PHP: "#4F5D95", Ruby: "#701516", Swift: "#F05138", Kotlin: "#A97BFF", Dart: "#00B4AB", HTML: "#e34c26", CSS: "#663399", SCSS: "#c6538c", Shell: "#89e051", PowerShell: "#012456", Lua: "#000080", Luau: "#00A2FF", Vue: "#41b883", Svelte: "#ff3e00", Astro: "#ff5a03", Elixir: "#6e4a7e", Haskell: "#5e5086", Scala: "#c22d40", Clojure: "#db5855", Zig: "#ec915c", Nix: "#7e7eff", R: "#198CE7", Julia: "#a270ba", Perl: "#0298c3", "Jupyter Notebook": "#DA5B0B", "Vim Script": "#199f4b", "Emacs Lisp": "#c065db", TeX: "#3D6117", Dockerfile: "#384d54", Makefile: "#427819", OCaml: "#ef7a08", "Objective-C": "#438eff", Assembly: "#6E4C13", Lean: "#4a7ad9" };
/** The most the API lists at once. A shorter answer is everything the person has. */
const PAGE = 100;

/**
 * Whether somebody has the repository GitHub shows on their profile, and the branch a link into it
 * has to name: many still use master. `found` is null when nobody could tell.
 */
async function profileRepo(login, list, get) {
  const mine = (r) => r.name.toLowerCase() === login.toLowerCase();
  const at = (r) => ({ found: true, name: r.name, branch: r.default_branch });
  const guess = { found: null, name: login, branch: "main" };
  if (!list) return guess;
  const listed = list.find(mine);
  if (listed) return at(listed);
  if (list.length < PAGE) return { ...guess, found: false };
  const answer = await get(`https://api.github.com/repos/${login}/${login}`).catch(() => null);
  if (answer?.ok) return at(await answer.json());
  return { ...guess, found: answer?.status === 404 ? false : null };
}

/**
 * Reads a profile the way the playground can: from a browser, with no token. Returns the shape
 * the renderer works on, plus `home` and whether the repositories are missing (`partial`).
 */
export async function fetchPublicProfile(login, { fetchImpl = fetch } = {}) {
  const get = (url) => fetchImpl(url, { signal: AbortSignal.timeout(15000) });
  const [days, user, repos] = await Promise.all([
    get(`https://github-contributions-api.jogruber.de/v4/${login}?y=last`),
    get(`https://api.github.com/users/${login}`).catch(() => null),
    get(`https://api.github.com/users/${login}/repos?per_page=${PAGE}&sort=pushed&type=owner`).catch(() => null),
  ]);
  if (days.status === 404) throw new Error(`GitHub has no user called "${login}".`);
  if (!days.ok) throw new Error("The contribution service is not answering right now. Try again in a minute.");
  const calendar = await days.json();
  const profile = user?.ok ? await user.json() : {};
  const list = repos?.ok ? await repos.json() : null;
  const name = profile.login ?? login;
  return {
    partial: !list, home: await profileRepo(name, list, get),
    login: name, name: profile.name ?? null, total: calendar.total.lastYear, days: calendar.contributions, stats: {},
    repos: (list ?? []).filter((r) => !r.fork).map((r) => ({
      name: r.name, stars: r.stargazers_count, pushedAt: r.pushed_at ?? r.created_at, size: r.size * 1024,
      languages: r.language ? [{ name: r.language, size: r.size * 1024 + 1, color: LANG[r.language] ?? null }] : [],
    })),
  };
}
