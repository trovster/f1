// The geometry of a morph: fitting a circuit into the stage, lining two laps
// up so points travel the least, and interpolating between them. No DOM.
import { MARGIN, resample, type Circuit, type Point } from "./circuit.ts";

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
// pitch: px per dot. (x, y): px position of dot (0, 0)'s cell corner.
export interface Fit {
  pitch: number;
  x: number;
  y: number;
}

export const POINTS = 720;
export const STROKE = 0.3; // stroke width as a share of the dot pitch (minimator: 6 / 20)

// Centre the drawing (grid minus its margin, plus a little air) in the frame.
export function fit(circuit: Circuit, frame: Frame, air = 1.5): Fit {
  const w = circuit.width - MARGIN * 2 + air * 2;
  const h = circuit.height - MARGIN * 2 + air * 2;
  const size = Math.min(frame.w / w, frame.h / h);
  return {
    pitch: size,
    x: frame.x + (frame.w - (circuit.width - MARGIN * 2) * size) / 2 - MARGIN * size,
    y: frame.y + (frame.h - (circuit.height - MARGIN * 2) * size) / 2 - MARGIN * size,
  };
}

// The lap as flat [x0, y0, x1, y1, …] in stage pixels.
export function lapPoints(lap: readonly Point[], at: Fit, count = POINTS): Float32Array {
  const out = new Float32Array(count * 2);
  resample(lap, count).forEach(([x, y], i) => {
    out[i * 2] = at.x + (x + 0.5) * at.pitch;
    out[i * 2 + 1] = at.y + (y + 0.5) * at.pitch;
  });
  return out;
}

// A small loop the first circuit grows out of.
export function seedLoop(frame: Frame, count = POINTS): Float32Array {
  const out = new Float32Array(count * 2);
  const r = Math.min(frame.w, frame.h) * 0.04;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    out[i * 2] = frame.x + frame.w / 2 + Math.cos(a) * r;
    out[i * 2 + 1] = frame.y + frame.h / 2 + Math.sin(a) * r;
  }
  return out;
}

export interface Alignment {
  offset: number;
  reverse: boolean;
  cost: number;
}

// Which cyclic shift of `to` (and whether to run it backwards) puts each of its
// points nearest the matching point of `from`: least total squared travel.
export function align(from: Float32Array, to: Float32Array): Alignment {
  const n = from.length / 2;
  let best: Alignment = { offset: 0, reverse: false, cost: Infinity };
  for (const reverse of [false, true]) {
    for (let k = 0; k < n; k++) {
      let cost = 0;
      for (let i = 0; i < n; i++) {
        const j = reverse ? (((k - i) % n) + n) % n : (k + i) % n;
        const dx = from[i * 2] - to[j * 2];
        const dy = from[i * 2 + 1] - to[j * 2 + 1];
        cost += dx * dx + dy * dy;
        if (cost >= best.cost) break;
      }
      if (cost < best.cost) best = { offset: k, reverse, cost };
    }
  }
  return best;
}

// Where, in the re-ordered lap, the destination's start line ends up.
export const startIndex = ({ offset, reverse }: Alignment, n: number) => (reverse ? offset : (n - offset) % n);

// A point `at` of the way round the loop (fractional, may be negative), as [x, y].
export function along(points: Float32Array, at: number): [number, number] {
  const n = points.length / 2;
  const lo = Math.floor(at);
  const f = at - lo;
  const a = (((lo % n) + n) % n) * 2;
  const b = ((((lo + 1) % n) + n) % n) * 2;
  return [lerp(points[a], points[b], f), lerp(points[a + 1], points[b + 1], f)];
}

// `to` re-ordered so that point i is the one `from` point i should travel to.
export function reorder(to: Float32Array, { offset, reverse }: Alignment): Float32Array {
  const n = to.length / 2;
  const out = new Float32Array(to.length);
  for (let i = 0; i < n; i++) {
    const j = reverse ? (((offset - i) % n) + n) % n : (offset + i) % n;
    out[i * 2] = to[j * 2];
    out[i * 2 + 1] = to[j * 2 + 1];
  }
  return out;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Each point eases on its own clock, delayed by up to `spread` of the duration
// by its distance round the loop from point 0, so the change sweeps round the
// lap but the loop stays continuous (the delay is cyclic).
export function interpolate(from: Float32Array, to: Float32Array, t: number, out: Float32Array, spread = 0.3) {
  const n = from.length / 2;
  for (let i = 0; i < n; i++) {
    const delay = (spread * (1 - Math.cos((i / n) * Math.PI * 2))) / 2;
    const e = easeInOut(clamp01((t - delay) / (1 - spread)));
    out[i * 2] = from[i * 2] + (to[i * 2] - from[i * 2]) * e;
    out[i * 2 + 1] = from[i * 2 + 1] + (to[i * 2 + 1] - from[i * 2 + 1]) * e;
  }
  return out;
}

export function polyline(points: Float32Array): string {
  let d = `M${points[0].toFixed(1)},${points[1].toFixed(1)}`;
  for (let i = 2; i < points.length; i += 2) d += `L${points[i].toFixed(1)},${points[i + 1].toFixed(1)}`;
  return d + "Z";
}
