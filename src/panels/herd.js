import { P, fitText, pixelText, rect, sprite } from "../pixel.js";
import { ANIMALS, ANIMAL_BOX } from "../sprites.js";
import { hashString, luminance, mix, mulberry32, readable, round } from "../util.js";
import { panel } from "./chrome.js";

const HEAD_COUNT = 20;

/** Largest-remainder split, so the herd always adds up to exactly twenty. */
export function splitHerd(languages, heads = HEAD_COUNT) {
  const exact = languages.map((l) => l.share * heads);
  const counts = exact.map(Math.floor);
  let left = heads - counts.reduce((a, b) => a + b, 0);
  exact.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, left).forEach(([, i]) => counts[i]++);
  return counts;
}

/** Dyes an animal in a language's colour and keeps its face, hooves and outline. */
function dye(animal, color) {
  const coat = luminance(color) < 0.05 ? mix(color, "#ffffff", 0.22) : color;
  const c = animal.colors;
  return { ...c, W: coat, B: mix(coat, "#000000", 0.42), S: mix(coat, "#000000", 0.2), D: c.S ? c.D : mix(coat, "#000000", 0.3) };
}

export function renderHerd({ theme: t, model, options, layout }) {
  const phone = layout === "phone";
  const W = phone ? 440 : 880;
  const animal = ANIMALS[options.animal];
  const rand = mulberry32(hashString(model.login));
  const langs = model.languages;
  const penW = phone ? W : 560;
  const penTop = 30;
  const penH = 122;
  const counts = splitHerd(langs);
  const order = counts.flatMap((n, i) => Array(n).fill(i));

  let grass = "";
  let blades = "";
  for (let x = P; x < penW - 16; x += 14) for (let y = penTop + 34; y < penTop + penH - 10; y += 12) {
    if (rand() > 0.45) blades += rect(x + Math.floor(rand() * 5) * P, y + Math.floor(rand() * 4) * P, P, P * 2);
    if (rand() > 0.8) grass += rect(x + Math.floor(rand() * 4) * P, y, P * 4, P);
  }
  let fence = rect(0, penTop + 22, penW, P) + rect(0, penTop + 28, penW, P);
  for (let x = 6; x < penW; x += 24) fence += rect(x, penTop + 18, 4, 16);

  const pitch = (penW - 20) / (HEAD_COUNT / 2);
  const cows = order.map((lang, i) => {
    const row = Math.floor(i / (HEAD_COUNT / 2));
    const col = i % (HEAD_COUNT / 2);
    const x = 10 + col * pitch + (pitch - ANIMAL_BOX.w * P) / 2 + (row ? 4 : -2);
    const y = penTop + 34 + row * 42 + Math.floor(rand() * 4) * P;
    const colors = dye(animal, langs[lang].color ?? "#9aa0ae");
    const graze = round(3.4 + rand() * 3, 1);
    return { y, svg: `<g transform="translate(${round(x)} ${y})">${sprite(animal.body, colors, { x: ANIMAL_BOX.bodyX * P })}` +
      `<g class="graze" style="animation-duration:${graze}s;animation-delay:-${round(rand() * graze, 1)}s">${sprite(animal.head, colors)}</g></g>` };
  }).sort((a, b) => a.y - b.y).map((c) => c.svg).join("");

  const lx = phone ? 14 : penW + 26;
  const cols = phone ? 2 : 1;
  const colW = phone ? (W - 28) / 2 : W - lx - 16;
  const rowH = phone ? 20 : 16;
  const ly = phone ? penTop + penH + 14 : penTop + (penH - langs.length * rowH) / 2 + 3;
  const legend = langs.map((l, i) => {
    const x = lx + (i % cols) * colW;
    const y = ly + Math.floor(i / cols) * rowH;
    const pct = l.share >= 0.001 ? `${(l.share * 100).toFixed(l.share < 0.1 ? 1 : 0)}%` : "<0.1%";
    const color = readable(l.color ?? "#9aa0ae", t.ui, 1.6);
    const end = x + colW - (phone ? 14 : 0);
    return `<path fill="${color}" d="${rect(x, y, 10, 10)}"/>` +
      pixelText(fitText(l.name, colW - 84), x + 18, y, { fill: t.text }) +
      pixelText(pct.replace("<", ""), end, y, { fill: t.muted, anchor: "end" });
  }).join("");
  const H = phone ? penTop + penH + 24 + Math.max(1, Math.ceil(langs.length / cols)) * rowH : penTop + penH + 2;

  const nobody = langs.length === 0
    ? pixelText("NO CODE IN PUBLIC REPOS YET", penW / 2, penTop + 84, { fill: t.text, anchor: "middle", shadow: t.soil }) : "";
  return panel({
    t, W, H, title: "THE HERD", note: "1 HEAD = 5% OF THE CODE",
    label: `${model.login}'s languages as a herd`,
    summary: langs.length ? langs.map((l) => `${l.name} ${(l.share * 100).toFixed(1)}%`).join(", ") + ", measured in bytes across public repositories." : "No public code yet.",
    css: "@keyframes graze{0%,42%{transform:translateY(0)}46%,92%{transform:translateY(8px)}96%,100%{transform:translateY(0)}}.graze{animation:graze 4s linear infinite}",
    body: `<rect y="${penTop}" width="${penW}" height="${penH}" fill="${t.grass[2]}"/><rect y="${penTop}" width="${penW}" height="26" fill="${t.hillNear}"/>` +
      `<path fill="${t.tuft[2]}" d="${grass}"/><path fill="${t.blade[2]}" d="${blades}"/><path fill="${t.fence}" d="${fence}"/>${cows}${nobody}` +
      (phone ? "" : `<path fill="${t.uiLine}" d="${rect(penW, penTop, P, penH)}"/>`) + legend,
  });
}
