import { ANIMALS } from "./sprites.js";
import { THEMES, THEME_NAMES } from "./themes.js";

export const PANELS = ["abduction", "rhythm", "herd", "stars"];
/** What a theme can draw. The first one is what you get without asking. */
export const panelsOf = (theme) => THEMES[theme].panels ?? PANELS;

/**
 * The one list of settings. The Action inputs, the command line and the playground
 * all read it, and a test fails if action.yml ever disagrees.
 */
export const OPTIONS = {
  user: { type: "text", default: "", about: "GitHub login to draw. Defaults to the owner of the repository." },
  panels: { type: "list", values: PANELS, default: [], about: `Which images to draw, comma separated: ${PANELS.join(", ")}, or all. Leave it out for the theme's main one.` },
  theme: { type: "choice", values: THEME_NAMES, default: "pasture", about: `One of ${THEME_NAMES.join(", ")}. The observatory has no animals and no abduction.` },
  animal: { type: "choice", values: Object.keys(ANIMALS), default: "cow", about: `Who gets abducted: ${Object.keys(ANIMALS).join(", ")}.` },
  herd: { type: "number", min: 1, max: 10, default: 7, about: "How many animals graze, one on each of your busiest days (1 to 10)." },
  speed: { type: "number", min: 0.5, max: 2, default: 1, about: "Pace of the animation, from 0.5 (calm) to 2 (panic)." },
  shading: { type: "choice", values: ["even", "github"], default: "even", about: "even ranks your active days so one huge day does not leave the field bare; github copies the site's shades." },
  title: { type: "text", default: "", about: "Name on the scoreboard. Defaults to the login." },
  headline: { type: "text", default: "", about: "One sentence about you, shown on the stars panel." },
  subline: { type: "text", default: "", about: "The small line under the headline in the observatory. Defaults to your top languages." },
  exclude: { type: "names", default: [], about: "Repositories to leave out, comma separated." },
  colors: { type: "colors", default: {}, about: "Your own colours over the theme, such as beam=#ff00aa, barn=#224488." },
};

const split = (v) => (Array.isArray(v) ? v : String(v).split(/[,\n]/)).map((s) => String(s).trim()).filter(Boolean);

/** Turns raw strings into checked settings, and says exactly what is wrong when they are not. */
export function parseOptions(raw = {}) {
  const out = {};
  for (const key of Object.keys(raw)) {
    if (!(key in OPTIONS)) throw new Error(`Unknown option "${key}". Available: ${Object.keys(OPTIONS).join(", ")}.`);
  }
  for (const [key, spec] of Object.entries(OPTIONS)) {
    const value = raw[key];
    if (value === undefined || value === null || value === "") { out[key] = structuredClone(spec.default); continue; }
    if (spec.type === "text") out[key] = String(value).trim();
    if (spec.type === "names") out[key] = split(value);
    if (spec.type === "choice") {
      const v = String(value).trim().toLowerCase();
      if (!spec.values.includes(v)) throw new Error(`${key}: "${value}" is not one of ${spec.values.join(", ")}.`);
      out[key] = v;
    }
    if (spec.type === "list") {
      const list = [...new Set(split(value).map((v) => v.toLowerCase()))];
      const bad = list.find((v) => v !== "all" && !spec.values.includes(v));
      if (bad) throw new Error(`${key}: "${bad}" is not one of ${spec.values.join(", ")}, all.`);
      out[key] = list;
    }
    if (spec.type === "number") {
      const n = Number(value);
      if (!Number.isFinite(n) || n < spec.min || n > spec.max) throw new Error(`${key}: "${value}" must be a number from ${spec.min} to ${spec.max}.`);
      out[key] = key === "herd" ? Math.round(n) : n;
    }
    if (spec.type === "colors") {
      // Commas, new lines or plain spaces: a space only separates when another name follows it.
      const pairs = typeof value === "object" ? Object.entries(value)
        : String(value).split(/[,;\n]|\s+(?=\w+\s*[=:])/).map((p) => p.trim()).filter(Boolean).map((p) => p.split(/[=:]/).map((s) => s.trim()));
      out[key] = Object.fromEntries(pairs.map(([name, hex]) => {
        if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex ?? "")) throw new Error(`colors: "${name}" needs a hex colour like #ff00aa${hex ? `, not "${hex}"` : ""}.`);
        return [name, hex];
      }));
    }
  }
  // Which panels exist depends on the theme, so this waits until both are known.
  const drawable = panelsOf(out.theme);
  if (out.panels.includes("all")) out.panels = [...drawable];
  if (out.panels.length === 0) out.panels = [drawable[0]];
  const missing = out.panels.find((p) => !drawable.includes(p));
  if (missing) throw new Error(`panels: the ${out.theme} theme has no "${missing}". It draws ${drawable.join(", ")}.`);
  return out;
}
