import { P, pixelText, rect } from "../pixel.js";
import { esc } from "../util.js";

export const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** The frame every data panel shares: one title bar, one border, one reduced-motion rule. */
export function panel({ t, W, H, title, note = "", label, summary, css = "", defs = "", body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t s" shape-rendering="crispEdges">
<title id="t">${esc(label)}</title><desc id="s">${esc(summary)}</desc>
<defs>${defs}</defs>
<style>${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<rect width="${W}" height="${H}" fill="${t.ui}"/>
${body}
<path fill="${t.uiLine}" d="${rect(0, 28, W, P)}"/>${pixelText(title, 14, 10, { fill: t.accent })}${note ? pixelText(note, W - 14, 10, { fill: t.muted, anchor: "end" }) : ""}
<path fill="${t.uiLine}" d="${rect(0, 0, W, P)}${rect(0, H - P, W, P)}${rect(0, 0, P, H)}${rect(W - P, 0, P, H)}"/>
</svg>`;
}
