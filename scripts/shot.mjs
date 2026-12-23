// Dev tool: photographs SVG files at chosen moments of their loop, in one headless browser.
// usage: node scripts/shot.mjs out.png width scale time|- background file.svg [file.svg...]
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [out, width, scale, time, background, ...files] = process.argv.slice(2);
const chrome = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const dir = mkdtempSync(join(tmpdir(), "moo-shot-"));
const proc = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const ws = await new Promise((ok, no) => {
  let log = "";
  proc.stderr.on("data", (d) => { log += d; const m = log.match(/ws:\/\/\S+/); if (m) ok(new WebSocket(m[0])); });
  setTimeout(() => no(new Error("browser did not start")), 20000).unref();
});
await new Promise((ok) => (ws.onopen = ok));
setTimeout(() => { console.error("shot: gave up after 40s"); proc.kill(); process.exit(1); }, 40000).unref();
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); } };
const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
  waiting.set(++id, (m) => (m.error ? no(new Error(m.error.message)) : ok(m.result)));
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const page = (m, p) => send(m, p, sessionId);
// Each SVG gets its own shadow root, so ids and class names from one file never reach another.
const svgs = files.map((f) => readFileSync(f, "utf8"));
await page("Emulation.setDeviceMetricsOverride", { width: Number(width), height: 800, deviceScaleFactor: Number(scale), mobile: false });
await page("Runtime.evaluate", { expression: `document.body.style.cssText="margin:0;padding:12px;display:grid;gap:12px;background:${background}";
  for (const s of ${JSON.stringify(svgs)}) { const h=document.createElement("div"); document.body.append(h); const r=h.attachShadow({mode:"open"}); r.innerHTML=s; const v=r.querySelector("svg"); v.style.cssText="width:100%;height:auto;display:block"; }` });
const times = time === "-" ? [null] : time.split(",").map(Number);
for (const [i, t] of times.entries()) {
  if (t !== null) await page("Runtime.evaluate", { expression: `for (const h of document.body.children) h.shadowRoot.getAnimations().forEach(a=>{a.pause(); a.currentTime=${t * 1000}})` });
  const { result } = await page("Runtime.evaluate", { expression: "document.documentElement.scrollHeight" });
  const clip = { x: 0, y: 0, width: Number(width), height: Math.max(...[result.value]), scale: 1 };
  const { data } = await page("Page.captureScreenshot", { format: "png", clip, captureBeyondViewport: true });
  writeFileSync(times.length > 1 ? out.replace(".png", `-${i}.png`) : out, Buffer.from(data, "base64"));
}
send("Browser.close").catch(() => {});
await Promise.race([new Promise((ok) => proc.on("exit", ok)), new Promise((ok) => setTimeout(ok, 3000))]);
proc.kill();
try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the profile folder is in tmp anyway */ }
process.exit(0);
