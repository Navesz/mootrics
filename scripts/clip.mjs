// Films the start and the end of a round for the README, frame by frame, so a slow computer makes the same clip.
// Needs Playwright (see browsers.mjs) and ffmpeg: node scripts/clip.mjs [seed]
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { chromium } = createRequire(import.meta.url)("playwright");
const seed = Number(process.argv[2] ?? 161);
/** The moment people who ask for less motion get to see. */
const pose = 7.4;
/**
 * The two clips. `view` is a width, a height and the pixels to a unit, `rate` the frames a second, and `takes` what
 * to film, in seconds since the start. The herd is home again at the end, so it loops. A phone gets the close-up it
 * plays in. That one moves all over in every frame, so it is shorter and has fewer of them to weigh about the same.
 */
const clips = {
  game: { view: [896, 428, 1], rate: 20, takes: [[0.6, 8.8], [37.6, 54]] },
  "game-phone": { view: [260, 430, 1.5], rate: 12, takes: [[0.6, 8.6], [43, 54]] },
};

const server = spawn(process.execPath, [`${root}/scripts/serve.mjs`], { env: { ...process.env, PORT: "8799" }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok, no) => { server.stdout.once("data", ok); server.once("exit", () => no(new Error("the playground did not start"))); });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route("**/scripts/pilots.mjs", (route) => route.fulfill({ contentType: "text/javascript", body: readFileSync(`${root}/scripts/pilots.mjs`, "utf8") }));
  await page.goto("http://localhost:8799/");
  for (const [name, { view, rate, takes }] of Object.entries(clips)) {
    const [light, dark, ...frames] = (await page.evaluate(async ([seed, rate, takes, pose, view]) => {
      const [{ Scene }, game, { buildModel, sampleProfile }, { resolveTheme }, { practised }] = await Promise.all(
        ["/scene.js", "/src/game.js", "/src/index.js", "/src/themes.js", "/scripts/pilots.mjs"].map((file) => import(file)));
      const model = buildModel(sampleProfile());
      const field = game.plant(model);
      const [scene, day] = ["dark", "light"].map((mode) => {
        const scene = new Scene(document.createElement("canvas"), { theme: resolveTheme("pasture", mode), animal: "cow", model, field });
        scene.resize(...view);
        return scene;
      });
      const shoot = (scene, t) => { scene.draw(round, t); return scene.canvas.toDataURL("image/png"); };
      const round = game.newRound(field);
      const pilot = practised(seed);
      const pictures = [];
      for (let n = 0; n <= takes.at(-1)[1] * rate; n++) {
        for (let i = 0; i < 120 / rate; i++) { game.step(round, pilot(round)); if (round.events.length) for (const s of [scene, day]) s.hear(round); }
        for (const s of [scene, day]) s.update(round, 1 / rate);
        const t = n / rate;
        if (!takes.some(([from, to]) => t >= from && t < to)) continue;
        pictures.push(shoot(scene, t));
        if (n === Math.round(pose * rate)) pictures.unshift(shoot(day, t), pictures.at(-1));
      }
      return pictures;
    }, [seed, rate, takes, pose, view])).map((url) => Buffer.from(url.split(",")[1], "base64"));
    writeFileSync(`${root}/docs/img/${name}-dark.png`, dark);
    writeFileSync(`${root}/docs/img/${name}-light.png`, light);
    const { status, stderr } = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(rate), "-i", "-",
      "-filter_complex", "split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", "-loop", "0", `${root}/docs/img/${name}.gif`], { input: Buffer.concat(frames) });
    if (status !== 0) throw new Error(`ffmpeg: ${stderr}`);
    console.log(`docs/img/${name}.gif: ${frames.length} frames, ${(statSync(`${root}/docs/img/${name}.gif`).size / 1024 / 1024).toFixed(2)} MB`);
  }
} finally {
  await browser.close();
  server.kill();
}
