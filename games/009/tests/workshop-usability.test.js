"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {workshop, openBlueprint, chooseLayout} = require("./workshop-harness");
const B = require("../js/blueprint");

function pieces(w) {
  openBlueprint(w);
  const layout = B.decode(w.id("blueprint-export").value);
  w.id("blueprint-close").click();
  return layout.pieces;
}

test("the touch ramp direction exposes uphill building without resetting the active run", () => {
  const w = workshop(), direction = w.id("ramp-uphill");
  assert.ok(direction, "the ramp direction control is available without a keyboard");
  const ramp = w.id("piece-grid").children.find(card => card.dataset.piece === "ramp");
  w.id("pause").click();
  w.id("drop").click();
  direction.click();
  assert.equal(direction.getAttribute("aria-pressed"), "true");
  assert.match(direction.textContent, /上斜/);
  assert.equal(w.id("in-play").textContent, "1");
  assert.equal(w.id("undo").disabled, true);
  assert.match(ramp.getAttribute("aria-label"), /uphill/);
  ramp.click();
  assert.equal(pieces(w).at(-1), "rise");
  assert.equal(w.id("in-play").textContent, "0");
  assert.equal(direction.getAttribute("aria-pressed"), "true");
  w.key("2", {code: "Digit2"}, w.id("scene"));
  assert.equal(pieces(w).at(-1), "rise");
  direction.click();
  ramp.click();
  assert.equal(pieces(w).at(-1), "ramp");
  ramp.click({shiftKey: true});
  assert.equal(pieces(w).at(-1), "rise");
  assert.equal(direction.getAttribute("aria-pressed"), "false");
  chooseLayout(w, "empty");
  assert.equal(direction.getAttribute("aria-pressed"), "false");
});

test("ramp direction disables offline and is held through graphics loss", () => {
  const w = workshop({webgl: false}), direction = w.id("ramp-uphill");
  assert.equal(direction.disabled, true);
  direction.click();
  assert.equal(direction.getAttribute("aria-pressed"), "false");
  w.doc.graphics = w.gl;
  w.id("retry").click();
  assert.equal(direction.disabled, false);
  direction.click();
  w.gl.lost = true;
  w.id("scene").fire("webglcontextlost");
  assert.equal(direction.disabled, true);
  w.gl.lost = false;
  w.id("scene").fire("webglcontextrestored");
  assert.equal(direction.disabled, false);
  assert.equal(direction.getAttribute("aria-pressed"), "true");
});

test("a stalled marble has a named timing result and remains available in replay", () => {
  const w = workshop();
  chooseLayout(w, "empty");
  w.id("trials-tab").click();
  w.id("speed").value = "0";
  w.id("speed").fire("input");
  w.id("drop").click();
  w.settle();
  assert.equal(w.id("trial-state").textContent, "Stalled");
  assert.equal(w.id("replay-outcome").textContent, "Stalled");
  assert.equal(w.id("review-run").disabled, false);
  assert.equal(w.id("finished").textContent, "0");
  assert.equal(w.id("trial-best").textContent, "—");
});

test("opening the active blueprint preserves the race and does not create a phantom undo step", () => {
  const w = workshop();
  w.id("pause").click();
  w.id("drop").click();
  openBlueprint(w);
  w.id("blueprint-input").value = w.id("blueprint-export").value;
  w.id("blueprint-input").fire("input");
  w.id("blueprint-load").click();
  assert.equal(w.id("blueprints").open, false);
  assert.equal(w.id("in-play").textContent, "1");
  assert.equal(w.id("undo").disabled, true);
  assert.equal(w.id("sim-state").textContent, "Physics paused");
});
