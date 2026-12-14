import test from "node:test";
import assert from "node:assert/strict";
import { compile, straighten } from "../src/circuit.ts";
import { align, along, fit, interpolate, lapPoints, reorder, startIndex } from "../src/morph.ts";

const frame = { x: 0, y: 0, w: 800, h: 600 };
const loop = (layout, length = 1000) => compile({ slug: "t", heading: "E", layout, length });
const oval = loop("S12 R3 S4 R3 S12 R3 S4 R3");
const tall = loop("S3 R3 S14 R3 S3 R3 S14 R3");

const cost = (a, b) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0);

test("a circuit is centred in its frame and keeps its grid aligned", () => {
  const at = fit(oval, frame);
  const points = lapPoints(straighten(oval), at, 400);
  const xs = [...points].filter((_, i) => i % 2 === 0);
  const ys = [...points].filter((_, i) => i % 2 === 1);
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 400) < 1e-3, "centred horizontally");
  assert.ok(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - 300) < 1e-3, "centred vertically");
  assert.ok(Math.max(...xs) < frame.w && Math.max(...ys) < frame.h);
  // The start dot sits at the centre of its cell.
  assert.ok(Math.abs(points[0] - (at.x + (oval.start[0] + 0.5) * at.pitch)) < 1e-3);
});

test("alignment finds the cyclic shift and direction that move points least", () => {
  const n = 120;
  const from = lapPoints(straighten(oval), fit(oval, frame), n);
  const to = lapPoints(straighten(oval), fit(oval, frame), n);
  assert.equal(align(from, to).cost, 0);

  const shifted = (k, reverse) => {
    const out = new Float32Array(to.length);
    for (let i = 0; i < n; i++) {
      const j = reverse ? (((k - i) % n) + n) % n : (k + i) % n;
      out[i * 2] = to[j * 2];
      out[i * 2 + 1] = to[j * 2 + 1];
    }
    return out;
  };
  for (const [k, reverse] of [[17, false], [53, true]]) {
    const scrambled = shifted(k, reverse);
    const found = align(from, scrambled);
    assert.equal(found.cost, 0, `recovers shift ${k}${reverse ? " reversed" : ""}`);
    assert.deepEqual(reorder(scrambled, found), from);
  }
});

test("the start line of the destination is found again after re-ordering", () => {
  const n = 120;
  const from = lapPoints(straighten(oval), fit(oval, frame), n);
  const to = lapPoints(straighten(tall), fit(tall, frame), n);
  const alignment = align(from, to);
  const goal = reorder(to, alignment);
  const i = startIndex(alignment, n);
  assert.deepEqual([goal[i * 2], goal[i * 2 + 1]], [to[0], to[1]]);
  assert.ok(alignment.cost <= cost(from, to), "never worse than not aligning");
});

test("interpolation starts at one lap, ends at the other, and keeps the loop closed", () => {
  const n = 60;
  const from = lapPoints(straighten(oval), fit(oval, frame), n);
  const to = lapPoints(straighten(tall), fit(tall, frame), n);
  const out = new Float32Array(from.length);
  assert.deepEqual(interpolate(from, to, 0, out), from);
  assert.deepEqual(interpolate(from, to, 1, out), to);
  const mid = interpolate(from, to, 0.5, out);
  // The closing step between the last and first point is no longer than the others.
  const gap = (i, j) => Math.hypot(mid[i * 2] - mid[j * 2], mid[i * 2 + 1] - mid[j * 2 + 1]);
  const steps = Array.from({ length: n - 1 }, (_, i) => gap(i, i + 1));
  assert.ok(gap(n - 1, 0) <= Math.max(...steps) * 1.5);
});

test("along walks a loop by fractional points, wrapping both ways", () => {
  const square = new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]);
  assert.deepEqual(along(square, 0.5), [5, 0]);
  assert.deepEqual(along(square, -0.5), [0, 5]);
  assert.deepEqual(along(square, 4), [0, 0]);
});
