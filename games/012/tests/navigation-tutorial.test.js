"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { application, MemoryStorage } = require("./fixtures.js");

test("the short tutorial follows real selection, follow and pause state, then can be replayed", () => {
  const p = application(), action = p.get("tutorial-action");
  assert.equal(p.get("tutorial-card").hidden, false);
  assert.match(p.get("tutorial-title").textContent, /01/);
  action.click();
  assert.equal(p.get("profile-name").textContent, "Saturn");
  assert.match(p.get("tutorial-title").textContent, /02/);
  action.click();
  assert.equal(p.get("view-name").textContent, "Following Saturn");
  assert.match(p.get("tutorial-title").textContent, /03/);
  action.click();
  assert.equal(p.get("status-text").textContent, "Paused");
  assert.match(p.get("tutorial-progress").textContent, /完成/);
  action.click();
  assert.equal(p.get("tutorial-card").hidden, true);
  p.get("tutorial-open").click();
  assert.equal(p.get("tutorial-card").hidden, false);
  assert.equal(p.get("profile-name").textContent, "Earth");
  assert.match(p.get("tutorial-title").textContent, /01/);
  assert.equal(p.doc.activeElement, action);
});

test("leaving the tutorial target never strands the learner on an impossible step", () => {
  const p = application();
  p.key("6"); p.key("f");
  assert.match(p.get("tutorial-title").textContent, /03/);
  p.key("3");
  assert.match(p.get("tutorial-title").textContent, /01/);
  p.get("tutorial-action").click();
  assert.equal(p.get("profile-name").textContent, "Saturn");
  assert.match(p.get("tutorial-title").textContent, /03/);
  p.key("f");
  assert.match(p.get("tutorial-title").textContent, /02/);
});

test("tutorial dismissal persists when allowed and denied storage never blocks learning", () => {
  const storage = new MemoryStorage(), a = application({ storage });
  a.get("tutorial-skip").click();
  assert.equal(application({ storage }).get("tutorial-card").hidden, true);
  const b = application({ denyStorage: true });
  b.get("tutorial-action").click(); b.get("tutorial-action").click(); b.get("tutorial-action").click();
  assert.match(b.get("tutorial-progress").textContent, /完成/);
  b.get("tutorial-action").click();
  assert.equal(b.get("tutorial-card").hidden, true);
});

test("arrow keys scroll the page outside the focused star map", () => {
  const p = application();
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
    assert.equal(p.key(key).defaultPrevented, false);
    assert.equal(p.key(key, { target: p.get("follow") }).defaultPrevented, false);
    assert.equal(p.key(key, { target: p.get("space") }).defaultPrevented, true);
    assert.equal(p.key(key, { target: p.get("speed") }).defaultPrevented, false);
  }
});

test("expanded map contains Tab focus and restores original inert states and focus on exit", () => {
  const p = application();
  const help = p.get("help-open"), tutorial = p.get("tutorial-card");
  help.inert = false; tutorial.inert = true;
  p.doc.querySelectorAll = () => [help, tutorial];
  help.focus(); p.get("expand").click();
  assert.equal(help.inert, true); assert.equal(tutorial.inert, true);
  assert.equal(p.doc.activeElement, p.get("space"));
  p.get("toggle-labels").focus();
  assert.equal(p.key("Tab", { target: p.get("toggle-labels") }).defaultPrevented, true);
  assert.equal(p.doc.activeElement, p.get("space"));
  p.key("Tab", { shiftKey: true, target: p.get("space") });
  assert.equal(p.doc.activeElement, p.get("toggle-labels"));
  p.key("Escape");
  assert.equal(help.inert, false); assert.equal(tutorial.inert, true);
  assert.equal(p.doc.activeElement, help);
});

test("losing window focus cancels an unfinished map drag", () => {
  const p = application(), canvas = p.get("space");
  canvas.emit("pointerdown", { button: 0, pointerId: 7, clientX: 100, clientY: 100 });
  assert.ok(canvas.classList.contains("dragging"));
  p.win.emit("blur");
  assert.ok(!canvas.classList.contains("dragging"));
  canvas.emit("pointermove", { pointerId: 7, clientX: 200, clientY: 200 });
  canvas.emit("pointerup", { pointerId: 7, clientX: 200, clientY: 200 });
  assert.equal(p.get("profile-name").textContent, "Earth");
});

test("closing an observing dialog in expanded mode returns focus to the usable map", () => {
  const p = application();
  p.get("expand").click();
  p.get("sky-open").click();
  p.get("sky-close").click();
  assert.equal(p.doc.activeElement, p.get("space"));
  assert.equal(p.get("expand").getAttribute("aria-pressed"), "true");
});

test("WebGL failure keeps the tutorial honest and leaves text tools available", () => {
  const p = application({ offline: true });
  assert.equal(p.get("tutorial-action").disabled, true);
  assert.match(p.get("tutorial-copy").textContent, /3D/);
  p.get("sky-open").click();
  assert.equal(p.get("observatory-dialog").open, true);
  assert.ok(p.get("sky-alt").textContent.endsWith("°"));
});
