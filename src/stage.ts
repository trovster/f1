// The stage: one canvas of dots and one SVG for the lap. A morph redraws a
// single polyline and the dots each frame, then settles into the finished lap.
// Nothing is rebuilt per frame.
import { GAP, lapPath, startAngle } from "./circuit.ts";
import {
  align,
  along,
  clamp01,
  easeInOut,
  fit,
  interpolate,
  lapPoints,
  lerp,
  polyline,
  reorder,
  seedLoop,
  startIndex,
  STROKE,
  type Fit,
  type Frame,
} from "./morph.ts";
import type { Entry } from "./tracks.ts";

const DURATION = 1300;
const LAP_DURATION = 2400;
const MIN_STROKE = 3; // px: on a very fine grid the line stays visible rather than hair-thin
const SCALE_MAX = 150; // px
const ROUND_METRES = [10, 20, 50, 100, 200, 500, 1000, 2000];
const MIN_DOT_GAP = 7; // px between drawn dots
const MIN_MARKER = 10; // px per dot for the start line, likewise

// Everything that interpolates besides the lap itself.
interface Pose extends Fit {
  mpd: number; // metres per dot
  cols: number; // grid size in dots
  rows: number;
  mx: number; // start line, px
  my: number;
  angle: number;
}

const mix = (a: Pose, b: Pose, t: number): Pose => ({
  pitch: lerp(a.pitch, b.pitch, t),
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  mpd: lerp(a.mpd, b.mpd, t),
  cols: lerp(a.cols, b.cols, t),
  rows: lerp(a.rows, b.rows, t),
  mx: lerp(a.mx, b.mx, t),
  my: lerp(a.my, b.my, t),
  angle: a.angle + (((b.angle - a.angle + 540) % 360) - 180) * t,
});

function query<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw Error(`Missing element: ${selector}`);
  return found;
}

export interface StageOptions {
  svg: SVGSVGElement;
  canvas: HTMLCanvasElement;
  frame: HTMLElement;
  // 0 → 1 as a morph eases, for numbers that should tick along with it.
  onTick?: (eased: number) => void;
}

export function createStage({ svg, canvas, frame, onTick }: StageOptions) {
  const ctx = canvas.getContext("2d")!;
  const morph = query<SVGPathElement>(svg, ".morph");
  const drawing = query<SVGGElement>(svg, ".drawing");
  const exact = query<SVGPathElement>(drawing, ".exact");
  const lap = query<SVGPathElement>(drawing, ".lap");
  const marker = query<SVGGElement>(svg, ".marker");

  let entry: Entry | undefined;
  let pose: Pose | undefined; // what is drawn right now
  let pts: Float32Array = new Float32Array(0);
  let frameId = 0;
  let lapRun: Animation | undefined;
  let width = 0;
  let height = 0;
  let colours = { dot: "", board: "" };

  const rect = (): Frame => {
    const box = frame.getBoundingClientRect();
    return { x: box.left, y: box.top, w: box.width, h: box.height };
  };

  function poseOf({ circuit, lap }: Entry, box: Frame): Pose {
    const at = fit(circuit, box);
    return {
      ...at,
      mpd: circuit.metresPerDot,
      cols: circuit.width,
      rows: circuit.height,
      mx: at.x + (lap[0][0] + 0.5) * at.pitch,
      my: at.y + (lap[0][1] + 0.5) * at.pitch,
      angle: startAngle(lap),
    };
  }

  // Canvas can't resolve light-dark(), so read the resolved colours back from CSS.
  function readColours() {
    const style = getComputedStyle(canvas);
    colours = { dot: style.color, board: style.caretColor };
  }

  function paintDots(p: Pose) {
    const dpr = devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // On a fine grid draw every few dots (always a subset of the lattice) so the field stays a field, not a haze.
    const step = Math.max(1, Math.ceil(MIN_DOT_GAP / p.pitch));
    const gap = p.pitch * step;
    const r = Math.min(2, Math.max(0.8, gap * 0.07));
    // Cell i has its dot at x + (i + .5) * pitch; only multiples of `step` are drawn.
    const first = (origin: number) => Math.ceil((-r - origin) / gap - 0.5) * step;
    const last = (origin: number, size: number) => Math.floor((size + r - origin) / gap - 0.5) * step;
    const dots = (i0: number, i1: number, j0: number, j1: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let j = j0; j <= j1; j += step) {
        const y = p.y + (j + 0.5) * p.pitch;
        for (let i = i0; i <= i1; i += step) {
          const x = p.x + (i + 0.5) * p.pitch;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };
    dots(first(p.x), last(p.x, width), first(p.y), last(p.y, height), colours.dot);
    // The drawing's own grid, where minimator would draw: a little stronger.
    dots(0, Math.round(p.cols) - 1, 0, Math.round(p.rows) - 1, colours.board);
  }

  // Minimator's stroke is 0.3 of a dot; the marker is drawn at one unit per dot.
  function paintMarker(p: Pose, stroke: number) {
    const unit = Math.max(p.pitch, MIN_MARKER);
    marker.setAttribute("transform", `translate(${p.mx.toFixed(2)} ${p.my.toFixed(2)}) rotate(${p.angle.toFixed(1)}) scale(${unit.toFixed(3)})`);
    marker.style.strokeWidth = String(stroke / unit);
  }

  // A scale bar of a round number of metres, as long as fits in SCALE_MAX px.
  const bar = query<HTMLElement>(frame, "#scalebar");
  const barLabel = query<HTMLElement>(frame, "#scalebar-label");
  function paintScale(p: Pose) {
    const perMetre = p.pitch / p.mpd;
    const metres = ROUND_METRES.findLast((m) => m * perMetre <= SCALE_MAX) ?? ROUND_METRES[0];
    bar.style.inlineSize = `${(metres * perMetre).toFixed(1)}px`;
    const label = metres >= 1000 ? `${metres / 1000} km` : `${metres} m`;
    if (barLabel.textContent !== label) barLabel.textContent = label;
  }

  function paint(p: Pose, line?: Float32Array) {
    pose = p;
    paintDots(p);
    const stroke = Math.max(STROKE * p.pitch, MIN_STROKE);
    paintMarker(p, stroke);
    paintScale(p);
    svg.style.setProperty("--stroke", `${stroke.toFixed(2)}px`);
    svg.style.setProperty("--stroke-units", `${((stroke * GAP) / p.pitch).toFixed(3)}`);
    if (line) morph.setAttribute("d", polyline(line));
  }

  // The finished lap in minimator units, scaled to the pitch.
  function settle({ lap: points }: Entry, p: Pose, animate: boolean) {
    svg.classList.remove("is-morphing");
    drawing.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${(p.pitch / GAP).toFixed(4)})`);
    const d = lapPath(points);
    exact.setAttribute("d", d);
    lap.setAttribute("d", d);
    lapRun?.cancel();
    if (animate)
      lapRun = lap.animate([{ strokeDashoffset: 0, opacity: 1 }, { strokeDashoffset: -1, opacity: 1 }], {
        duration: LAP_DURATION,
        easing: "cubic-bezier(.5, 0, .3, 1)",
      });
  }

  function show(next: Entry, animate: boolean) {
    cancelAnimationFrame(frameId);
    lapRun?.cancel();
    entry = next;
    const box = rect();
    const target = poseOf(next, box);
    const to = lapPoints(next.lap, target);

    if (!animate) {
      pts = to;
      paint(target);
      settle(next, target, false);
      onTick?.(1);
      return;
    }

    // The first arrival grows out of a small loop; later ones leave from wherever the last stopped.
    const first = !pose;
    const start: Pose = first ? { ...target, cols: 0, rows: 0 } : pose!;
    const from = first ? seedLoop(box, to.length / 2) : pts.slice();
    const alignment = align(from, to);
    const goal = reorder(to, alignment);
    const n = from.length / 2;
    // The start line laps the loop to its new place, riding the morphing curve.
    const half = n / 2;
    const lapTo = ((startIndex(alignment, n) + half) % n) - half;
    const live = new Float32Array(from.length);
    const begin = performance.now();
    svg.classList.add("is-morphing");

    const tick = (now: number) => {
      const t = clamp01((now - begin) / DURATION);
      const eased = easeInOut(t);
      pts = interpolate(from, goal, t, live);
      const here = mix(start, target, eased);
      [here.mx, here.my] = along(pts, lapTo * eased);
      paint(here, pts);
      onTick?.(eased);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        pts = to;
        paint(target);
        settle(next, target, true);
      }
    };
    frameId = requestAnimationFrame(tick);
  }

  let sized = "";
  function resize() {
    const box = rect();
    const key = `${innerWidth}x${innerHeight}@${devicePixelRatio}:${box.x},${box.y},${box.w},${box.h}`;
    if (key === sized) return;
    sized = key;
    const dpr = devicePixelRatio || 1;
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const root = document.documentElement.style;
    root.setProperty("--cx", `${box.x + box.w / 2}px`);
    root.setProperty("--cy", `${box.y + box.h / 2}px`);
    root.setProperty("--fw", `${box.w}px`);
    root.setProperty("--fh", `${box.h}px`);
    readColours();
    if (entry) show(entry, false);
  }

  return {
    show,
    resize,
    repaint() {
      readColours();
      if (pose) paintDots(pose);
    },
  };
}
