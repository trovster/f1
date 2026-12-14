import test from "node:test";
import assert from "node:assert/strict";
import { countries, indexFromHash, kilometres, matches, NO_FILTER, orderTracks, swipe, wrap } from "../src/state.ts";

const track = (title, status, country = "Italy") => ({ title, status, country, city: title, location: `${title}, ${country}` });

test("tracks run current, then future, then former, alphabetical and accent-blind within each", () => {
  const ordered = orderTracks([
    track("Zandvoort", "former"),
    track("Österreichring", "former"),
    track("Monza", "current"),
    track("Autódromo Hermanos Rodríguez", "current"),
    track("Madring", "future"),
    track("Albert Park", "current"),
  ]);
  assert.deepEqual(
    ordered.map((t) => t.title),
    ["Albert Park", "Autódromo Hermanos Rodríguez", "Monza", "Madring", "Österreichring", "Zandvoort"],
  );
});

test("filters combine, ignore case and accents, and need every typed word", () => {
  const rodriguez = track("Autódromo Hermanos Rodríguez", "current", "Mexico");
  assert.equal(matches(rodriguez, NO_FILTER), true);
  assert.equal(matches(rodriguez, { ...NO_FILTER, query: "autodromo rodriguez" }), true);
  assert.equal(matches(rodriguez, { ...NO_FILTER, query: "MEXICO" }), true);
  assert.equal(matches(rodriguez, { ...NO_FILTER, query: "mexico monza" }), false);
  assert.equal(matches(rodriguez, { ...NO_FILTER, status: "former" }), false);
  assert.equal(matches(rodriguez, { ...NO_FILTER, status: "current", country: "Mexico" }), true);
  assert.equal(matches(rodriguez, { ...NO_FILTER, country: "Italy" }), false);
});

test("countries are unique and sorted", () => {
  assert.deepEqual(countries([{ country: "Spain" }, { country: "Austria" }, { country: "Spain" }, { country: "Åland" }]), ["Åland", "Austria", "Spain"]);
});

test("navigation wraps round the list and hashes name a track or fall back to the first", () => {
  assert.equal(wrap(-1, 78), 77);
  assert.equal(wrap(78, 78), 0);
  assert.equal(wrap(5, 78), 5);
  const slugs = ["a-circuit", "silverstone-circuit"];
  assert.equal(indexFromHash("#silverstone-circuit", slugs), 1);
  assert.equal(indexFromHash("#nowhere", slugs), 0);
  assert.equal(indexFromHash("", slugs), 0);
});

test("lengths read as kilometres to the metre", () => {
  assert.equal(kilometres(5891), "5.891");
  assert.equal(kilometres(3340), "3.340");
});

test("a swipe needs distance and a mostly horizontal direction", () => {
  assert.equal(swipe(-120, 10), -1, "left → next");
  assert.equal(swipe(120, -10), 1, "right → previous");
  assert.equal(swipe(20, 0), 0, "too short");
  assert.equal(swipe(-100, 90), 0, "a diagonal scroll is not a swipe");
});
