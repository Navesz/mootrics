const LEVELS = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];

const REPOS = `repositories(first: 100, after: $after, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER, orderBy: {field: PUSHED_AT, direction: DESC}) {
  totalCount
  pageInfo { hasNextPage endCursor }
  nodes {
    name stargazerCount pushedAt createdAt
    languages(first: 12, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } }
  }
}`;
const FIRST = `query($login: String!, $after: String) { user(login: $login) {
  login name ${REPOS}
  contributionsCollection {
    totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
  }
} }`;
const NEXT = `query($login: String!, $after: String) { user(login: $login) { ${REPOS} } }`;
/** Five pages is 500 repositories: past that the picture no longer changes, only the wait. */
const MAX_PAGES = 5;

async function graphql(query, variables, token, fetchImpl) {
  let failure;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((ok) => setTimeout(ok, 1500 * attempt));
    let res;
    try {
      res = await fetchImpl("https://api.github.com/graphql", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "mootrics" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(20000),
      });
    } catch (error) {
      failure = new Error(`Could not reach GitHub: ${error.message}`);
      continue;
    }
    if (res.status >= 500) { failure = new Error(`GitHub answered ${res.status}. It is usually brief.`); continue; }
    if (res.status === 401) throw new Error("GitHub refused the token. Check that it is valid and not expired.");
    if (!res.ok) throw new Error(`GitHub answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const { data, errors } = await res.json();
    if (errors?.some((e) => e.type === "NOT_FOUND")) throw new Error(`There is no GitHub user called "${variables.login}". Organizations do not have a contribution graph.`);
    if (errors?.length && !data?.user) throw new Error(`GitHub said: ${errors[0].message}`);
    return data;
  }
  throw failure;
}

/** Reads one public profile and returns the plain shape the renderer works on. */
export async function fetchProfile(login, token, { fetchImpl = fetch } = {}) {
  const { user } = await graphql(FIRST, { login, after: null }, token, fetchImpl);
  if (!user) throw new Error(`There is no GitHub user called "${login}". Organizations do not have a contribution graph.`);
  const nodes = [...user.repositories.nodes];
  let page = user.repositories.pageInfo;
  for (let i = 1; i < MAX_PAGES && page.hasNextPage; i++) {
    const next = await graphql(NEXT, { login, after: page.endCursor }, token, fetchImpl);
    nodes.push(...next.user.repositories.nodes);
    page = next.user.repositories.pageInfo;
  }
  const c = user.contributionsCollection;
  return {
    login: user.login,
    name: user.name,
    total: c.contributionCalendar.totalContributions,
    days: c.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({
      date: d.date, count: d.contributionCount, level: LEVELS.indexOf(d.contributionLevel),
    }))),
    stats: {
      commits: c.totalCommitContributions,
      pullRequests: c.totalPullRequestContributions,
      reviews: c.totalPullRequestReviewContributions,
      issues: c.totalIssueContributions,
      publicRepos: user.repositories.totalCount,
    },
    repos: nodes.filter(Boolean).map((r) => {
      const languages = r.languages.edges.map((e) => ({ name: e.node.name, color: e.node.color, size: e.size }));
      return {
        name: r.name, stars: r.stargazerCount, pushedAt: r.pushedAt ?? r.createdAt,
        size: languages.reduce((sum, l) => sum + l.size, 0), languages,
      };
    }),
  };
}
