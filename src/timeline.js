import { round } from "./util.js";

/**
 * One shared loop written as CSS keyframes. Every track also gets its pose at the
 * poster moment as a plain style, so the picture is complete before the animation
 * starts, with reduced motion, and in anything that only draws the first frame.
 */
export class Timeline {
  constructor({ duration, poster }) {
    this.duration = duration;
    this.poster = poster;
    this.rules = [];
    this.count = 0;
  }

  /** frames: [seconds, {x, y, r, s, o}, easing?]. Every frame of a track lists the same keys. */
  track(frames) {
    const id = `k${this.count++}`;
    const T = this.duration;
    const sorted = [...frames].sort((a, b) => a[0] - b[0]);
    if (sorted[0][0] > 0) sorted.unshift([0, sorted[0][1]]);
    if (sorted.at(-1)[0] < T) sorted.push([T, sorted.at(-1)[1]]);

    const steps = sorted
      .map(([t, pose, ease]) =>
        `${round((t / T) * 100, 3)}%{${css(pose)}${ease ? `;animation-timing-function:${ease}` : ""}}`)
      .join("");
    this.rules.push(
      `@keyframes ${id}{${steps}}` +
      `.${id}{${css(sample(sorted, this.poster))};animation:${id} ${round(T)}s linear -${round(this.poster)}s infinite}`,
    );
    return id;
  }

  css() {
    return this.rules.join("");
  }
}

const css = ({ x, y, r, s, o }) => {
  const transform = [
    x !== undefined || y !== undefined ? `translate(${round(x ?? 0)}px,${round(y ?? 0)}px)` : "",
    r !== undefined ? `rotate(${round(r)}deg)` : "",
    s !== undefined ? `scale(${round(s, 3)})` : "",
  ].filter(Boolean).join(" ");
  return [transform && `transform:${transform}`, o !== undefined && `opacity:${round(o)}`].filter(Boolean).join(";");
};

function sample(frames, t) {
  for (let i = 0; i < frames.length - 1; i++) {
    const [t0, a] = frames[i];
    const [t1, b] = frames[i + 1];
    if (t < t0 || t > t1) continue;
    const k = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
    return Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * k]));
  }
  return frames.at(-1)[1];
}
