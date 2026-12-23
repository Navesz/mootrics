import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchProfile } from "../src/github.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const repo = (name) => ({ name, stargazerCount: 1, pushedAt: null, createdAt: "2026-01-01T00:00:00Z", languages: { edges: [{ size: 9, node: { name: "Go", color: "#0ff" } }] } });
const page = (names, next) => ({ totalCount: 3, pageInfo: { hasNextPage: Boolean(next), endCursor: next ?? null }, nodes: names.map(repo) });
const contributionsCollection = {
  totalCommitContributions: 1, totalPullRequestContributions: 2, totalPullRequestReviewContributions: 3, totalIssueContributions: 4,
  contributionCalendar: { totalContributions: 5, weeks: [{ contributionDays: [{ date: "2026-01-04", contributionCount: 5, contributionLevel: "FOURTH_QUARTILE" }] }] },
};
const first = (p) => json({ data: { user: { login: "a", name: "A", repositories: p, contributionsCollection } } });
const queue = (...answers) => { const calls = []; return [async (url, init) => { calls.push(JSON.parse(init.body)); return answers.shift()(); }, calls]; };

test("follows the pages and maps the fields", async () => {
  const [fetchImpl, calls] = queue(() => first(page(["one", "two"], "CURSOR")), () => json({ data: { user: { repositories: page(["three"]) } } }));
  const p = await fetchProfile("a", "t", { fetchImpl });
  assert.deepEqual(p.repos.map((r) => r.name), ["one", "two", "three"]);
  assert.equal(calls[1].variables.after, "CURSOR");
  assert.deepEqual(p.days, [{ date: "2026-01-04", count: 5, level: 4 }]);
  assert.equal(p.repos[0].pushedAt, "2026-01-01T00:00:00Z", "an empty repo has no push date");
});

test("tries again when GitHub hiccups", async () => {
  const [fetchImpl, calls] = queue(() => new Response("bad gateway", { status: 502 }), () => first(page(["one"])));
  await fetchProfile("a", "t", { fetchImpl });
  assert.equal(calls.length, 2);
});

test("explains a missing user and a bad token without retrying", async () => {
  const [missing, c1] = queue(() => json({ data: { user: null }, errors: [{ type: "NOT_FOUND", message: "nope" }] }));
  await assert.rejects(fetchProfile("nobody", "t", { fetchImpl: missing }), /no GitHub user called "nobody"/);
  assert.equal(c1.length, 1);
  const [denied] = queue(() => json({}, 401));
  await assert.rejects(fetchProfile("a", "t", { fetchImpl: denied }), /refused the token/);
});
