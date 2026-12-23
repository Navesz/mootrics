import { mix } from "./util.js";

/**
 * A theme is two scenes: what people see in GitHub's dark mode and in light mode.
 * `grass` is the five contribution levels, from "nothing that day" to "very busy".
 * A theme with its own `panels` is drawn by its own renderer and brings its own colours.
 */
export const THEMES = {
  pasture: {
    label: "Pasture",
    about: "Night in dark mode, a sunny day in light mode.",
    dark: {
      sky: ["#0b1030", "#131a45", "#1e2459", "#33306f", "#54407f"],
      star: "#e9ecff", orb: "#f4efcf", orbShade: "#d6cfa6", cloud: "#2a2f63", cloudShade: "#222755",
      hillFar: "#231f52", hillNear: "#12213a", soil: "#0c1a1b",
      grass: ["#14282a", "#1c5136", "#23793a", "#37a845", "#6fdc5a"],
      flowers: ["#fff3b0", "#ff9ecb", "#ffffff"],
      fence: "#7a5a48", barn: "#a83240", barnShade: "#7d2338", trim: "#f0e4d0", window: "#ffd36b",
      roof: "#3a2033", silo: "#8e93b0", siloShade: "#6b7094", tree: "#143b33", treeShade: "#0d2a29",
      hull: "#c9d1ea", hullLight: "#f4f7ff", hullShade: "#7f89b3", glass: "#8fe9ff", glassEdge: "#d9faff",
      alien: "#7dff7a", beam: "#a6ff8f", light1: "#ff5d8f", light2: "#ffe066",
      ui: "#070a1e", uiLine: "#2b3170", text: "#ffffff", muted: "#a3abdc", accent: "#8dff8a", accent2: "#ffd84d",
    },
    light: {
      sky: ["#5bb8f0", "#7cc8f4", "#9ed8f7", "#c1e7f8", "#e2f4f3"],
      star: "#ffffff", orb: "#fff2a8", orbShade: "#ffdf6b", cloud: "#ffffff", cloudShade: "#d8eefa",
      hillFar: "#a4d6b5", hillNear: "#76bf74", soil: "#c9b98a",
      grass: ["#e3dcae", "#b9dc7a", "#86c653", "#4fa63f", "#2b8438"],
      flowers: ["#ffffff", "#ffd84d", "#ff8fbf"],
      fence: "#a9794f", barn: "#cf4343", barnShade: "#a23038", trim: "#fff6e6", window: "#5a3b4a",
      roof: "#6b2a35", silo: "#d9dde8", siloShade: "#b3b9cc", tree: "#3f8f4e", treeShade: "#2f7443",
      hull: "#c3cbe0", hullLight: "#ffffff", hullShade: "#7a84a8", glass: "#7fdcf2", glassEdge: "#e6fbff",
      alien: "#4fd64a", beam: "#fff27a", light1: "#ff4d7d", light2: "#ffb800",
      ui: "#ffffff", uiLine: "#bcd6e6", text: "#16283a", muted: "#51697d", accent: "#237a33", accent2: "#a85b00",
    },
  },
  mars: {
    label: "Mars",
    about: "Red dust, two shades of thin air, and somehow still cows.",
    dark: {
      sky: ["#1a0b1c", "#2b1024", "#45182a", "#6b2730", "#96402f"],
      star: "#ffe2cf", orb: "#cfa58c", orbShade: "#a87c68", cloud: "#5a2231", cloudShade: "#4a1b2c",
      hillFar: "#5a1f2c", hillNear: "#3a1524", soil: "#260e17",
      grass: ["#431a20", "#7a2c26", "#b0452a", "#e2692f", "#ffa24a"],
      flowers: ["#8df5ff", "#ffe9a8", "#ffffff"],
      fence: "#8f6a68", barn: "#c9c2cf", barnShade: "#978fa3", trim: "#5fd9e8", window: "#9bf6ff",
      roof: "#6a6076", silo: "#b7afbf", siloShade: "#8a8196", tree: "#6a2430", treeShade: "#4f1b28",
      hull: "#d8cfe0", hullLight: "#ffffff", hullShade: "#8c7f9d", glass: "#8ff0ff", glassEdge: "#dcfbff",
      alien: "#8dff6b", beam: "#8ff4ff", light1: "#ff4f7b", light2: "#ffe066",
      ui: "#14070f", uiLine: "#5c2733", text: "#fff3ea", muted: "#dba795", accent: "#ffb35c", accent2: "#8df5ff",
    },
    light: {
      sky: ["#f0b48a", "#f4c29c", "#f8d1b0", "#fbdfc6", "#fdecd9"],
      star: "#ffffff", orb: "#fffaf0", orbShade: "#ffe9c9", cloud: "#fbe3cf", cloudShade: "#f3cfb3",
      hillFar: "#e59a72", hillNear: "#cf7650", soil: "#b85f42",
      grass: ["#eab592", "#de8a5e", "#cc6238", "#a94322", "#7f2a17"],
      flowers: ["#ffffff", "#7fe3f0", "#ffe27a"],
      fence: "#8a5a50", barn: "#f3eef5", barnShade: "#cfc6d6", trim: "#2f9fb3", window: "#246b80",
      roof: "#8b8098", silo: "#ece5f0", siloShade: "#c5bccd", tree: "#a8472f", treeShade: "#8a3626",
      hull: "#d9d2e2", hullLight: "#ffffff", hullShade: "#8b80a0", glass: "#79dbec", glassEdge: "#e4fbff",
      alien: "#4fc93f", beam: "#fffbe0", light1: "#ff3f6e", light2: "#ffc400",
      ui: "#fff8f1", uiLine: "#ecc7ad", text: "#3b1710", muted: "#8a5140", accent: "#a13a16", accent2: "#0f6f83",
    },
  },
  arcade: {
    label: "Arcade",
    about: "A cabinet in the corner with the brightness turned up.",
    dark: {
      sky: ["#05020f", "#0d0524", "#1c0a42", "#3a0f66", "#6d1580"],
      star: "#ffffff", orb: "#ff5fb7", orbShade: "#d13aa0", cloud: "#2a0f57", cloudShade: "#220b49",
      hillFar: "#3b0f70", hillNear: "#1a0838", soil: "#0a0418",
      grass: ["#170a33", "#143a7a", "#0f73c4", "#12b9e8", "#5ffbf1"],
      flowers: ["#ff5fb7", "#fff36b", "#ffffff"],
      fence: "#7a35c9", barn: "#d1259a", barnShade: "#94187a", trim: "#5ffbf1", window: "#fff36b",
      roof: "#4a0f7a", silo: "#6a3fd6", siloShade: "#4a28a8", tree: "#3d1787", treeShade: "#2b0f66",
      hull: "#c5b8ff", hullLight: "#ffffff", hullShade: "#7a5fe0", glass: "#ff9ae0", glassEdge: "#ffe0f7",
      alien: "#b6ff3d", beam: "#ff8df0", light1: "#5ffbf1", light2: "#fff36b",
      ui: "#05020f", uiLine: "#6d1f9e", text: "#ffffff", muted: "#c49cf0", accent: "#5ffbf1", accent2: "#ff7ccb",
    },
    light: {
      sky: ["#c9b6ff", "#d8c4ff", "#e8d2fd", "#f6dcf6", "#ffe6ef"],
      star: "#ffffff", orb: "#ff9ed2", orbShade: "#ff7cc0", cloud: "#ffffff", cloudShade: "#eddcff",
      hillFar: "#c5a0f0", hillNear: "#a27be6", soil: "#8d68d8",
      grass: ["#ded0fb", "#a7d3fb", "#5fb4f2", "#2d84dd", "#2350b8"],
      flowers: ["#ff5fb0", "#fff27a", "#ffffff"],
      fence: "#7d4fd0", barn: "#ee4aa8", barnShade: "#c42f8b", trim: "#ffffff", window: "#4a1b8c",
      roof: "#6a2bb0", silo: "#b9a3f5", siloShade: "#957bdf", tree: "#7650d6", treeShade: "#5f3cbc",
      hull: "#cfc5f7", hullLight: "#ffffff", hullShade: "#7d6bcf", glass: "#ff9fdc", glassEdge: "#ffe9f8",
      alien: "#7bd916", beam: "#fff6a0", light1: "#00bfd6", light2: "#ff9f1c",
      ui: "#ffffff", uiLine: "#d5c0f7", text: "#24104f", muted: "#6a4fa3", accent: "#1f55c4", accent2: "#b81d7d",
    },
  },
  winter: {
    label: "Winter",
    about: "Frozen ground. The grass that survives is the work you did.",
    dark: {
      sky: ["#07142b", "#0c2140", "#143357", "#1f4a6e", "#336a85"],
      star: "#ffffff", orb: "#eaf6ff", orbShade: "#c3dcee", cloud: "#1d3f60", cloudShade: "#183653",
      hillFar: "#28587a", hillNear: "#a9c9dd", soil: "#6f97b3",
      grass: ["#c4dcea", "#8fd0d8", "#4fb3b0", "#1f8d83", "#0b6460"],
      flowers: ["#ffffff", "#ff7a85", "#ffffff"],
      fence: "#5d4a4a", barn: "#a5323f", barnShade: "#7c2435", trim: "#f2f8ff", window: "#ffd36b",
      roof: "#eaf6ff", silo: "#9fb3c9", siloShade: "#7c92ab", tree: "#1e4f5c", treeShade: "#163e4b",
      hull: "#cfdbec", hullLight: "#ffffff", hullShade: "#7e93b5", glass: "#9ff0ff", glassEdge: "#e4fcff",
      alien: "#7dff7a", beam: "#fff0a6", light1: "#ff5d73", light2: "#ffe066",
      ui: "#051022", uiLine: "#2b5673", text: "#ffffff", muted: "#a4c8de", accent: "#8ff0e4", accent2: "#ffd84d",
    },
    light: {
      sky: ["#a8d4ec", "#bcdff1", "#d0e9f6", "#e2f2f9", "#f1f9fc"],
      star: "#ffffff", orb: "#fffbe6", orbShade: "#fff0b8", cloud: "#ffffff", cloudShade: "#dcecf5",
      hillFar: "#cfe3ee", hillNear: "#f4fafd", soil: "#c3d9e6",
      grass: ["#f7fcff", "#b9e6e6", "#74c9c4", "#339f97", "#0f6f6a"],
      flowers: ["#ff7a85", "#ffffff", "#ffffff"],
      fence: "#8b6f63", barn: "#cf4343", barnShade: "#a23038", trim: "#ffffff", window: "#5a3b4a",
      roof: "#ffffff", silo: "#d3dfea", siloShade: "#aebfd0", tree: "#4a8a86", treeShade: "#377370",
      hull: "#c6d2e4", hullLight: "#ffffff", hullShade: "#7a8dab", glass: "#86dff2", glassEdge: "#eafcff",
      alien: "#45c943", beam: "#ffe98a", light1: "#ff4d68", light2: "#ffb400",
      ui: "#ffffff", uiLine: "#c2d9e6", text: "#12303f", muted: "#4b6d80", accent: "#0f6f6a", accent2: "#a65200",
    },
  },
  pocket: {
    label: "Pocket",
    about: "Four greens and a pair of AA batteries.",
    dark: {
      sky: ["#0f2a18", "#0f2a18", "#17381f", "#17381f", "#1f4a26"],
      star: "#8bac0f", orb: "#9bbc0f", orbShade: "#7f9f10", cloud: "#1f4a26", cloudShade: "#1f4a26",
      hillFar: "#245a2a", hillNear: "#17381f", soil: "#0b2012",
      grass: ["#16351d", "#2b5c26", "#4a7c1f", "#7f9f10", "#b4d420"],
      flowers: ["#d8f06a", "#d8f06a", "#d8f06a"],
      fence: "#5b8a1c", barn: "#4a7c1f", barnShade: "#2f6224", trim: "#b4d420", window: "#d8f06a",
      roof: "#1f4a26", silo: "#6b9417", siloShade: "#4a7c1f", tree: "#2b5c26", treeShade: "#1f4a26",
      hull: "#9bbc0f", hullLight: "#d8f06a", hullShade: "#4a7c1f", glass: "#6b9417", glassEdge: "#b4d420",
      alien: "#e6f99a", beam: "#d8f06a", light1: "#0f2a18", light2: "#e6f99a",
      ui: "#0b2012", uiLine: "#3a6b22", text: "#d8f06a", muted: "#9bbc0f", accent: "#e6f99a", accent2: "#b4d420",
    },
    light: {
      sky: ["#c4d36a", "#c4d36a", "#cedb7a", "#cedb7a", "#d9e48c"],
      star: "#e9f0b0", orb: "#eef4bd", orbShade: "#e0e99a", cloud: "#e3eba2", cloudShade: "#d3de85",
      hillFar: "#a3b84a", hillNear: "#7f9a35", soil: "#93a94a",
      grass: ["#cbd982", "#a3b84a", "#7a9632", "#4b7029", "#22481f"],
      flowers: ["#eef4bd", "#eef4bd", "#eef4bd"],
      fence: "#4b7029", barn: "#5b7d2d", barnShade: "#3d5f27", trim: "#e3eba2", window: "#22481f",
      roof: "#2d5523", silo: "#8fa83f", siloShade: "#6b8a30", tree: "#4b7029", treeShade: "#3a5c25",
      hull: "#a9bd52", hullLight: "#eef4bd", hullShade: "#4b7029", glass: "#cbd982", glassEdge: "#eef4bd",
      alien: "#2d5523", beam: "#f4f9cf", light1: "#22481f", light2: "#eef4bd",
      ui: "#dde793", uiLine: "#a3b84a", text: "#1b3a1a", muted: "#46652a", accent: "#22481f", accent2: "#3a5c25",
    },
  },
  observatory: {
    label: "Observatory",
    about: "No cows. Your repositories as a constellation and your year as a signal.",
    panels: ["stars", "rhythm", "herd"],
    dark: {
      sky: ["#0a0f1c", "#05070d", "#0e1526"], star: "#cfe4ff",
      ui: "#05070d", uiLine: "#233047", grid: "#1a2436", text: "#e8eefb", muted: "#8b9ab5", faint: "#74839c",
      accent: "#5ee7ff", accent2: "#a78bfa", accent3: "#3ddc97",
    },
    light: {
      sky: ["#f5f7fc", "#ffffff", "#eef2f9"], star: "#2a3b58",
      ui: "#ffffff", uiLine: "#d3dcea", grid: "#e3e9f3", text: "#0c1424", muted: "#5c6b83", faint: "#64728a",
      accent: "#0274ae", accent2: "#6d28d9", accent3: "#047857",
    },
  },
};

export const THEME_NAMES = Object.keys(THEMES);
/** What `colors` accepts. The sky and grass ramps only make sense as a set, so they stay with the theme. */
export const colorNames = (name) => Object.keys(THEMES[name].dark).filter((k) => !Array.isArray(THEMES[name].dark[k]));

/** Resolves a theme by name and mode, then applies the user's own colours on top. */
export function resolveTheme(name, mode, overrides = {}) {
  const theme = THEMES[name];
  if (!theme) throw new Error(`Unknown theme "${name}". Available: ${THEME_NAMES.join(", ")}.`);
  const base = { ...theme[mode] };
  const names = colorNames(name);
  for (const [key, value] of Object.entries(overrides)) {
    if (!names.includes(key)) throw new Error(`Unknown colour "${key}". The ${name} theme has: ${names.join(", ")}.`);
    base[key] = value;
  }
  if (!base.grass) return { ...base, id: mode, name };
  return {
    ...base,
    id: mode,
    name,
    blade: base.grass.map((c, i) => mix(c, mode === "dark" ? "#ffffff" : "#ffffcc", 0.12 + i * 0.045)),
    tuft: base.grass.map((c) => mix(c, "#000000", mode === "dark" ? 0.24 : 0.13)),
  };
}
