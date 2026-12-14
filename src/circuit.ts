// Compiles a circuit's turtle path into minimator primitives: horizontal and
// vertical lines and quarter circles on a dot grid, nothing else.
// Shared by the browser, tests and tools/circuit.mjs (Node strips the types).

export type Heading = "N" | "E" | "S" | "W";
export type Point = [number, number];
export type Segment =
  | { type: "line"; from: Point; to: Point; length: number }
  | {
      type: "arc";
      from: Point;
      to: Point;
      radius: number;
      sweep: 0 | 1;
      center: Point;
      length: number;
    };

export interface Track {
  slug: string;
  title: string;
  location: string;
  city: string;
  country: string;
  direction: string;
  length: number;
  turns: number;
  status: "current" | "former" | "future";
  enabled: boolean;
  featured?: boolean;
  url: string;
  heading?: Heading;
  layout?: string;
  body: string;
}

export interface Circuit {
  width: number;
  height: number;
  thickness: number;
  segments: Segment[];
  start: Point;
  heading: Heading;
  closed: boolean;
  end: Point;
  endHeading: Heading;
  distance: number;
  metresPerDot: number;
}

export const GAP = 20; // minimator's dot spacing, in SVG units
export const MARGIN = 4; // dots around the drawing
export const THICKNESS = 6; // minimator stroke width (1–10)

const VECTORS: Record<Heading, Point> = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
};
const ORDER: Heading[] = ["N", "E", "S", "W"];
const turn = (h: Heading, by: 1 | -1) => ORDER[(ORDER.indexOf(h) + by + 4) % 4];

export function parseTrack(slug: string, source: string): Track {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(source);
  if (!match) throw Error(`${slug}: missing frontmatter`);
  const data: Record<string, unknown> = {};
  for (const line of match[1].split("\n")) {
    const pair = /^(\w+):\s*(.*)$/.exec(line);
    if (!pair) continue;
    try {
      data[pair[1]] = JSON.parse(pair[2]);
    } catch {
      data[pair[1]] = pair[2];
    }
  }
  return { ...(data as Omit<Track, "slug" | "body">), slug, body: match[2].trim() };
}

// "(L1 R1)*3" → "L1 R1 L1 R1 L1 R1", innermost groups first.
export function expand(path: string): string[] {
  let out = path;
  const group = /\(([^()]*)\)\*(\d+)/;
  while (group.test(out)) {
    out = out.replace(group, (_, body: string, n: string) =>
      Array(Number(n)).fill(body).join(" "),
    );
  }
  return out.split(/\s+/).filter(Boolean);
}

export function compile(track: Pick<Track, "slug" | "layout" | "heading" | "length">): Circuit {
  if (!track.layout || !track.heading) throw Error(`${track.slug}: no layout`);
  const start = track.heading;
  let heading = start;
  let at: Point = [0, 0];
  const raw: Segment[] = [];

  for (const token of expand(track.layout)) {
    const m = /^([SLR])(\d+)$/.exec(token);
    if (!m || Number(m[2]) < 1) throw Error(`${track.slug}: bad token "${token}"`);
    const n = Number(m[2]);
    const [dx, dy] = VECTORS[heading];
    if (m[1] === "S") {
      const to: Point = [at[0] + dx * n, at[1] + dy * n];
      const last = raw.at(-1);
      // Merge consecutive straights into one minimator line.
      if (last?.type === "line" && last.to[0] === at[0] && last.to[1] === at[1] && sameDirection(last, dx, dy)) {
        last.to = to;
        last.length += n;
      } else raw.push({ type: "line", from: at, to, length: n });
      at = to;
    } else {
      const next = turn(heading, m[1] === "R" ? 1 : -1);
      const [sx, sy] = VECTORS[next];
      const to: Point = [at[0] + (dx + sx) * n, at[1] + (dy + sy) * n];
      // Screen y points down, so a right turn is clockwise: sweep 1.
      raw.push({
        type: "arc",
        from: at,
        to,
        radius: n,
        sweep: m[1] === "R" ? 1 : 0,
        center: [at[0] + sx * n, at[1] + sy * n],
        length: (Math.PI * n) / 2,
      });
      at = to;
      heading = next;
    }
  }

  // Quarter arcs stay inside their endpoints' box, so endpoints bound everything.
  const xs = raw.flatMap((s) => [s.from[0], s.to[0]]).concat(0);
  const ys = raw.flatMap((s) => [s.from[1], s.to[1]]).concat(0);
  const ox = MARGIN - Math.min(...xs);
  const oy = MARGIN - Math.min(...ys);
  const shift = ([x, y]: Point): Point => [x + ox, y + oy];
  const segments = raw.map((s) =>
    s.type === "arc"
      ? { ...s, from: shift(s.from), to: shift(s.to), center: shift(s.center) }
      : { ...s, from: shift(s.from), to: shift(s.to) },
  );
  const distance = segments.reduce((sum, s) => sum + s.length, 0);

  return {
    width: Math.max(...xs) - Math.min(...xs) + 1 + MARGIN * 2,
    height: Math.max(...ys) - Math.min(...ys) + 1 + MARGIN * 2,
    thickness: THICKNESS,
    segments,
    start: shift([0, 0]),
    heading: start,
    closed: at[0] === 0 && at[1] === 0 && heading === start,
    end: at,
    endHeading: heading,
    distance,
    metresPerDot: track.length / distance,
  };
}

function sameDirection(line: Segment, dx: number, dy: number) {
  return Math.sign(line.to[0] - line.from[0]) === dx && Math.sign(line.to[1] - line.from[1]) === dy;
}

// Dot index → minimator SVG coordinate (dots sit at the centre of each cell).
export const unit = (v: number) => (v + 0.5) * GAP;

// ---- Straight diagonals ----------------------------------------------------
// minimator can only step a diagonal: a run of small quarter turns alternating
// left and right. For display, each such staircase becomes the straight line it
// stands for, blended into its neighbours. Big corners, turns the same way
// twice, single jogs such as chicanes, and alternating runs that wander off a
// straight line (esses) are kept.

const STAIR_RADIUS = 4; // dots: alternating arcs up to this size may be steps
const STAIR_ARCS = 4; // at least two steps make a staircase
const STAIR_WANDER = 2.5; // dots a staircase may stray from its straight line
const ARC_STEP = 0.25; // dots between samples along an arc
const BLEND_MAX = 6; // dots of path a blend may replace either side of a kink
const BLEND_ERROR = 0.5; // dots a blend may pull away from the kink

type Vec = [number, number];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const len = (v: Vec) => Math.hypot(v[0], v[1]);

function arcPoints(s: Extract<Segment, { type: "arc" }>): Point[] {
  const a0 = Math.atan2(s.from[1] - s.center[1], s.from[0] - s.center[0]);
  const steps = Math.max(2, Math.ceil(s.length / ARC_STEP));
  const out: Point[] = [];
  for (let k = 1; k < steps; k++) {
    const a = a0 + ((s.sweep ? 1 : -1) * (k / steps) * Math.PI) / 2;
    out.push([s.center[0] + Math.cos(a) * s.radius, s.center[1] + Math.sin(a) * s.radius]);
  }
  out.push(s.to);
  return out;
}

// The lap as a closed polyline in dot units, starting on the start line
// (the first point is not repeated at the end). `straight: false` keeps every
// minimator staircase as drawn.
export function straighten(circuit: Circuit, straight = true): Point[] {
  const segs = circuit.segments;
  const step = (s: Segment) => s.type === "arc" && s.radius <= STAIR_RADIUS;

  // Begin the walk where alternation breaks, so no staircase wraps past the start.
  let begin = 0;
  const arcs = segs.flatMap((s, i) => (s.type === "arc" ? [i] : []));
  for (let k = 0; k < arcs.length; k++) {
    const s = segs[arcs[k]] as Extract<Segment, { type: "arc" }>;
    const prev = segs[arcs[(k - 1 + arcs.length) % arcs.length]] as Extract<Segment, { type: "arc" }>;
    if (!step(s) || prev.sweep === s.sweep) {
      begin = arcs[k];
      break;
    }
  }
  const order = segs.map((_, i) => segs[(begin + i) % segs.length]);

  // Staircases: [first arc, last arc] positions in `order`, an even number of arcs.
  const runs = new Map<number, number>();
  let open: number[] = [];
  const close = () => {
    if (open.length % 2) open.pop();
    if (straight && open.length >= STAIR_ARCS) runs.set(open[0], open.at(-1)!);
    open = [];
  };
  // How far the path between two segments strays from the line joining its ends.
  const wander = (first: number, last: number) => {
    const a = order[first].from;
    const ab = sub(order[last].to, a);
    const l = len(ab) || 1;
    let most = 0;
    for (let j = first; j <= last; j++) {
      const s = order[j];
      let mid: Point = s.to;
      if (s.type === "arc") {
        const v = sub([(s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2], s.center);
        mid = [s.center[0] + (v[0] / len(v)) * s.radius, s.center[1] + (v[1] / len(v)) * s.radius];
      }
      for (const p of [s.to, mid]) most = Math.max(most, Math.abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / l);
    }
    return most;
  };
  order.forEach((s, i) => {
    if (s.type !== "arc") return;
    const last = open.length ? (order[open.at(-1)!] as Extract<Segment, { type: "arc" }>) : undefined;
    if (step(s) && last && last.sweep !== s.sweep) {
      open.push(i);
      // Each new step must keep the run on one straight line; if not, the run ends before it.
      if (open.length % 2 === 0 && open.length >= STAIR_ARCS && wander(open[0], i) > STAIR_WANDER) {
        const pair = open.splice(-2);
        close();
        open = pair;
      }
    } else {
      close();
      if (step(s)) open.push(i);
    }
  });
  close();

  // Dense outline, with each staircase as one straight line between two kinks.
  const points: Point[] = [order[0].from];
  const kinks: number[] = [];
  for (let i = 0; i < order.length; i++) {
    const end = runs.get(i);
    if (end !== undefined) {
      kinks.push(points.length - 1);
      points.push(order[end].to);
      kinks.push(points.length - 1);
      i = end;
    } else {
      const s = order[i];
      points.push(...(s.type === "line" ? [s.to] : arcPoints(s)));
    }
  }
  points.pop(); // the loop closes on the first point

  const out = kinks.length ? blend(points, [...new Set(kinks.map((k) => k % points.length))]) : points;
  return startAt(out, circuit.start);
}

// Round each kink with a cubic that leaves and joins the path tangentially.
function blend(points: Point[], kinks: number[]): Point[] {
  const n = points.length;
  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + len(sub(points[i % n], points[i - 1])));
  const total = cum[n];
  // Position s (any real, cyclic) → point and unit tangent.
  const locate = (s: number): { p: Point; t: Vec } => {
    const at = ((s % total) + total) % total;
    let lo = 0;
    let hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= at) lo = mid;
      else hi = mid;
    }
    const a = points[lo];
    const b = points[(lo + 1) % n];
    const d = sub(b, a);
    const l = len(d) || 1;
    const f = (at - cum[lo]) / l;
    return { p: [a[0] + d[0] * f, a[1] + d[1] * f], t: [d[0] / l, d[1] / l] };
  };

  const windows = kinks
    .map((i) => {
      const a = sub(points[i], points[(i - 1 + n) % n]);
      const b = sub(points[(i + 1) % n], points[i]);
      const cos = (a[0] * b[0] + a[1] * b[1]) / (len(a) * len(b) || 1);
      const half = Math.acos(Math.max(-1, Math.min(1, cos))) / 2;
      return { s: cum[i], d: half > 0.01 ? Math.min(BLEND_MAX, (2 * BLEND_ERROR) / Math.sin(half)) : 0 };
    })
    .sort((x, y) => x.s - y.s);
  // Neighbouring windows never overlap.
  windows.forEach((w, k) => {
    const prev = windows[(k - 1 + windows.length) % windows.length];
    const next = windows[(k + 1) % windows.length];
    const gap = (x: number, y: number) => (((y - x) % total) + total) % total || total;
    w.d = Math.min(w.d, 0.45 * gap(prev.s, w.s), 0.45 * gap(w.s, next.s));
  });

  const out: Point[] = [];
  windows.forEach((w, k) => {
    if (w.d > 0) {
      const a = locate(w.s - w.d);
      const b = locate(w.s + w.d);
      const h = w.d * 0.55;
      const c1: Point = [a.p[0] + a.t[0] * h, a.p[1] + a.t[1] * h];
      const c2: Point = [b.p[0] - b.t[0] * h, b.p[1] - b.t[1] * h];
      for (let j = 0; j <= 12; j++) {
        const t = j / 12;
        const u = 1 - t;
        out.push([
          u * u * u * a.p[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b.p[0],
          u * u * u * a.p[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b.p[1],
        ]);
      }
    }
    // The untouched path up to the next window.
    const next = windows[(k + 1) % windows.length];
    const from = w.s + w.d;
    let to = next.s - next.d;
    while (to <= from) to += total;
    for (let j = 0; j < 2 * n; j++) {
      const s = cum[j % n] + total * Math.floor(j / n);
      if (s > from && s < to) out.push(points[j % n]);
      if (s >= to) break;
    }
  });
  return out;
}

// Rotate the loop to begin exactly at the point nearest `start`.
function startAt(points: Point[], start: Point): Point[] {
  const n = points.length;
  let best = { i: 0, p: points[0], d: Infinity };
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const ab = sub(points[(i + 1) % n], a);
    const l2 = ab[0] ** 2 + ab[1] ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((start[0] - a[0]) * ab[0] + (start[1] - a[1]) * ab[1]) / l2));
    const p: Point = [a[0] + ab[0] * t, a[1] + ab[1] * t];
    const d = len(sub(p, start));
    if (d < best.d) best = { i, p, d };
  }
  const rest = [...points.slice(best.i + 1), ...points.slice(0, best.i + 1)];
  return [best.p, ...rest.filter((p, k) => k < rest.length - 1 || len(sub(p, best.p)) > 1e-9)];
}

// The lap as an SVG path in minimator units (GAP per dot).
export function lapPath(lap: readonly Point[]): string {
  return lap.map(([x, y], i) => `${i ? "L" : "M"}${unit(x).toFixed(1)},${unit(y).toFixed(1)}`).join("") + "Z";
}

// `count` points evenly spaced round a closed polyline, from its first point.
export function resample(lap: readonly Point[], count: number): Point[] {
  const n = lap.length;
  const lengths = lap.map((p, i) => len(sub(lap[(i + 1) % n], p)));
  const total = lengths.reduce((a, b) => a + b, 0);
  const out: Point[] = [];
  let i = 0;
  let travelled = 0;
  for (let k = 0; k < count; k++) {
    const target = (k * total) / count;
    while (i < n - 1 && travelled + lengths[i] < target) travelled += lengths[i++];
    const f = lengths[i] ? Math.min(1, (target - travelled) / lengths[i]) : 0;
    const a = lap[i];
    const b = lap[(i + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

// Direction of travel across the start line, in degrees (0 = east, 90 = south).
// Looks half a dot ahead: the start can sit on a vertex, so lap[1] may equal lap[0].
export function startAngle(lap: readonly Point[]): number {
  const a = lap[0];
  const b = lap.find((p) => len(sub(p, a)) >= 0.5) ?? lap[1];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

// A standalone SVG: the dot grid, the lap and a red start/finish line.
export function svg(circuit: Circuit, options: { dots?: string; ink?: string; paper?: string } = {}): string {
  const { dots = "#9a9aa3", ink = "#111", paper = "transparent" } = options;
  const w = circuit.width * GAP;
  const h = circuit.height * GAP;
  const lap = straighten(circuit);
  const [sx, sy] = lap[0];
  const startLine = `<line x1="0" y1="${-GAP}" x2="0" y2="${GAP}" transform="translate(${unit(sx).toFixed(1)} ${unit(sy).toFixed(1)}) rotate(${startAngle(lap).toFixed(1)})" stroke="#e10600" stroke-width="${circuit.thickness}" stroke-linecap="round"></line>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<defs><pattern id="dot" width="${GAP}" height="${GAP}" patternUnits="userSpaceOnUse"><circle cx="${GAP / 2}" cy="${GAP / 2}" r="1.5" fill="${dots}"></circle></pattern></defs>
<rect width="${w}" height="${h}" fill="${paper}"></rect><rect width="${w}" height="${h}" fill="url(#dot)"></rect>
<path d="${lapPath(lap)}" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="${circuit.thickness}"></path>${startLine}
</svg>`;
}
