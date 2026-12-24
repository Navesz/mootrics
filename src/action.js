import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchProfile } from "./github.js";
import { OPTIONS, PANELS, VARIANTS, parseOptions, renderAll, snippet } from "./index.js";

const input = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim();

/** Either of these on the tip of a branch says mootrics drew it. Every version so far writes both. */
const MESSAGE = "Draw the pasture";
const SIGNATURE = "Drawn by [mootrics]";
/** Every file mootrics ever puts there. Anything else on the branch is somebody's work. */
const OURS = new Set(["README.md", ...PANELS.flatMap((panel) => VARIANTS.map((v) => `${panel}${v.suffix}.svg`))]);

/**
 * Publishes the images as the only commit of their own branch. The branch is replaced
 * on every run, so the profile's history never fills up with "update stats" commits.
 * A branch that holds anything mootrics did not draw is left alone.
 */
export function publish(files, { url, branch, token, server = "https://github.com" }) {
  const dir = mkdtempSync(join(tmpdir(), "mootrics-"));
  const auth = Buffer.from(`x-access-token:${token}`).toString("base64");
  // The token travels in the environment: on the command line any process could read it.
  const env = {
    ...process.env, GIT_TERMINAL_PROMPT: "0",
    ...(token && { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `http.${server}/.extraheader`, GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${auth}` }),
  };
  const ref = `refs/heads/${branch}`;
  const git = (...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const step = (what, work) => {
    try { return work(); } catch (error) {
      const why = String(error.stderr ?? error.message).trim();
      const hint = /403|denied|not granted/i.test(why)
        ? "\nThe workflow needs:\n\npermissions:\n  contents: write" : "";
      throw new Error(`Could not ${what} the "${branch}" branch: ${why}${hint}`);
    }
  };
  const readme = () => { try { return git("show", "FETCH_HEAD:README.md"); } catch { return ""; } };
  try {
    git("init", "-q");
    // Asking first keeps "there is no such branch" apart from "GitHub did not answer".
    const tip = step("read", () => {
      if (!git("ls-remote", url, ref).split("\n").some((line) => line.endsWith(`\t${ref}`))) return "";
      git("fetch", "-q", "--depth=1", url, ref);
      return git("rev-parse", "FETCH_HEAD").trim();
    });
    if (tip) {
      const signed = git("log", "-1", "--format=%s", tip).trim() === MESSAGE || readme().startsWith(SIGNATURE);
      const stranger = git("ls-tree", "-z", "--name-only", tip).split("\0").find((name) => name && !OURS.has(name));
      if (!signed || stranger) {
        const why = signed ? `holds "${stranger}", which mootrics did not draw` : "already exists and mootrics did not draw it";
        throw new Error(`branch: "${branch}" ${why}, so it was left alone. Set branch to a name nothing else uses, or delete "${branch}" yourself if you no longer need it.`);
      }
    }
    step("push", () => {
      git("checkout", "-q", "--orphan", branch);
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      git("add", ".");
      git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
        "commit", "-q", "-m", MESSAGE);
      // The lease makes the push fail if the branch is no longer the one that was just checked.
      git("push", "-q", `--force-with-lease=${ref}:${tip}`, url, `HEAD:${ref}`);
    });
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
  // Replacing a branch wholesale is only safe on one this Action owns. These never are, so say so before drawing.
  if (["main", "master", "gh-pages", process.env.GITHUB_REF_NAME, input("default-branch")].includes(branch)) {
    throw new Error(`branch: "${branch}" would be overwritten. Pick a name nothing else uses, such as mootrics.`);
  }
  const profile = await fetchProfile(options.user || owner, token);
  const files = renderAll(profile, raw);
  const server = process.env.GITHUB_SERVER_URL ?? "https://github.com";
  publish({ ...files, "README.md": `${SIGNATURE}(https://github.com/Navesz/mootrics). This branch is replaced on every run.\n` },
    { url: `${server}/${repository}.git`, branch, token, server });
  const block = snippet(owner, options.panels, { branch, repo, user: profile.login, look: options });
  console.log(`Drew ${Object.keys(files).length} images for ${profile.login} on the "${branch}" branch.`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### The cows are out\n\nPaste this in your README:\n\n\`\`\`html\n${block}\n\`\`\`\n`);
  }
}
