import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchProfile } from "../src/github.js";
import { OPTIONS, parseOptions, renderAll, snippet } from "../src/index.js";

const input = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim();

/**
 * Publishes the images as the only commit of their own branch. The branch is replaced
 * on every run, so the profile's history never fills up with "update stats" commits.
 */
export function publish(files, { url, branch, token, server = "https://github.com" }) {
  const dir = mkdtempSync(join(tmpdir(), "mootrics-"));
  const auth = Buffer.from(`x-access-token:${token}`).toString("base64");
  // The token travels in the environment: on the command line any process could read it.
  const env = {
    ...process.env, GIT_TERMINAL_PROMPT: "0",
    ...(token && { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `http.${server}/.extraheader`, GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${auth}` }),
  };
  const git = (...args) => execFileSync("git", args, { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    git("init", "-q");
    git("checkout", "-q", "--orphan", branch);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    git("add", ".");
    git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
      "commit", "-q", "-m", "Draw the pasture");
    git("push", "-q", "--force", url, `HEAD:refs/heads/${branch}`);
  } catch (error) {
    const why = String(error.stderr ?? error.message).trim();
    const hint = /403|denied|not granted/i.test(why)
      ? "\nThe workflow needs:\n\npermissions:\n  contents: write" : "";
    throw new Error(`Could not push the "${branch}" branch: ${why}${hint}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function run() {
  const raw = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, input(k)]).filter(([, v]) => v));
  const options = parseOptions(raw);
  const token = input("token");
  const branch = input("branch") || "mootrics";
  const repository = process.env.GITHUB_REPOSITORY ?? "";
  const [owner, repo] = repository.split("/");
  // Replacing a branch wholesale is only safe on one this Action owns.
  if (["main", "master", "gh-pages", process.env.GITHUB_REF_NAME, input("default-branch")].includes(branch)) {
    throw new Error(`branch: "${branch}" would be overwritten. Pick a name nothing else uses, such as mootrics.`);
  }
  const profile = await fetchProfile(options.user || owner, token);
  const files = renderAll(profile, raw);
  const server = process.env.GITHUB_SERVER_URL ?? "https://github.com";
  publish({ ...files, "README.md": "Drawn by [mootrics](https://github.com/Navesz/mootrics). This branch is replaced on every run.\n" },
    { url: `${server}/${repository}.git`, branch, token, server });
  const block = snippet(owner, options.panels, { branch, repo });
  console.log(`Drew ${Object.keys(files).length} images for ${profile.login} on the "${branch}" branch.`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### The cows are out\n\nPaste this in your README:\n\n\`\`\`html\n${block}\n\`\`\`\n`);
  }
}

if (process.env.GITHUB_ACTIONS === "true" && !process.env.MOOTRICS_TEST) {
  run().catch((error) => {
    // Workflow commands are line based; %0A keeps a multi-line hint in one annotation.
    console.log(`::error::${error.message.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
    process.exitCode = 1;
  });
}
