import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { compile, expand, parseTrack, resample, startAngle, straighten } from "../src/circuit.ts";

const dir = new URL("../src/tracks/", import.meta.url);
const tracks = readdirSync(dir)
  .filter((file) => file.endsWith(".md"))
  .map((file) => parseTrack(file.slice(0, -3), readFileSync(new URL(file, dir), "utf8")));

test("the path language expands groups and closes a simple loop", () => {
  assert.deepEqual(expand("S2 (L1 (R1)*2)*2"), ["S2", "L1", "R1", "R1", "L1", "R1", "R1"]);
  const loop = compile({ slug: "loop", heading: "E", layout: "S4 R2 S1 R2 S4 R2 S1 R2", length: 1000 });
  assert.equal(loop.closed, true);
  assert.deepEqual(loop.start, [6, 4], "drawing is shifted inside the margin");
  assert.equal(loop.segments.length, 8);
  assert.deepEqual(resample(straighten(loop), 4)[0], loop.start);
  assert.equal(compile({ slug: "open", heading: "E", layout: "S4 R2", length: 1 }).closed, false);
  assert.throws(() => compile({ slug: "bad", heading: "E", layout: "S4 X2", length: 1 }), /bad token/);
});

for (const track of tracks.filter((t) => t.enabled)) {
  test(`${track.slug} is a closed, detailed minimator drawing`, () => {
    assert.ok(track.layout, "has a layout");
    assert.match(track.heading, /^[NESW]$/);
    const circuit = compile(track);
    assert.ok(circuit.closed, `ends at [${circuit.end}] heading ${circuit.endHeading}`);
    assert.ok(Math.max(circuit.width, circuit.height) >= 100, "at least 100 dots across");
    assert.ok(circuit.segments.length >= 40, "at least 40 minimator elements");
    const quarters = circuit.segments.reduce((n, s) => n + (s.type === "arc" ? (s.sweep ? 1 : -1) : 0), 0);
    const expected = { Clockwise: 4, "Anti-clockwise": -4, "Figure of Eight": 0 }[track.direction];
    assert.equal(quarters, expected, `runs ${track.direction}: net right-hand quarter turns`);
    // Only minimator primitives: axis-aligned lines and quarter arcs.
    for (const s of circuit.segments) {
      if (s.type === "line") assert.ok(s.from[0] === s.to[0] || s.from[1] === s.to[1]);
      else assert.equal(Math.abs(s.to[0] - s.from[0]), Math.abs(s.to[1] - s.from[1]));
    }
    // Straightened for display, the lap starts by the line and never strays far from the drawing.
    const lap = straighten(circuit);
    const drawn = resample(straighten(circuit, false), 3000);
    assert.ok(Math.hypot(lap[0][0] - circuit.start[0], lap[0][1] - circuit.start[1]) < 3, "starts by the line");
    const nearest = (p) => Math.min(...drawn.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
    const stray = Math.max(...resample(lap, 300).map(nearest));
    assert.ok(stray < 3, `strays ${stray.toFixed(2)} dots from the minimator drawing`);
  });
}

test("start angle skips a repeated first point", () => {
  assert.equal(startAngle([[5, 5], [5, 5], [5, 2], [8, 2]]), -90);
});
