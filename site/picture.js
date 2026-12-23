import { CARD_SCALE, card } from "./src/share.js";

/** An SVG as something a canvas can draw. */
export async function rasterize(svg) {
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  await image.decode();
  return image;
}

/** A PNG of the frame with each picture in its place. `pictures` are images or canvases that have a size. */
export async function paintCard(words, pictures) {
  const frame = card({ ...words, sizes: pictures.map((p) => [p.width, p.height]) });
  const canvas = Object.assign(document.createElement("canvas"), { width: frame.width * CARD_SCALE, height: frame.height * CARD_SCALE });
  const pen = canvas.getContext("2d");
  pen.scale(CARD_SCALE, CARD_SCALE);
  pen.imageSmoothingEnabled = false;
  const back = await rasterize(frame.svg);
  pen.drawImage(back, 0, 0, frame.width, frame.height);
  frame.slots.forEach((s, i) => pen.drawImage(pictures[i], s.x, s.y, s.w, s.h));
  for (const p of [back, ...pictures]) if (p instanceof Image) URL.revokeObjectURL(p.src);
  return new Promise((ok, no) => canvas.toBlob((blob) => (blob ? ok(blob) : no(new Error("The browser did not make a picture."))), "image/png"));
}

export function download(blob, name) {
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Phones have a sheet for this. Everywhere else a link goes to the clipboard. Answers what happened, or null when the person changed their mind. */
export async function send({ text = "", url }) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share(text ? { text, url } : { url }); return "Sent"; } catch (error) { if (error.name === "AbortError") return null; }
  }
  await navigator.clipboard.writeText(text ? `${text} ${url}` : url);
  return "Copied";
}
