"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { OrbitCamera, labelLayout } = require("../js/camera.js");
const { bindGestures, bindDialog } = require("../js/controls.js");
const { bodies } = require("../js/catalog.js");
const { START_DAYS, systemAt } = require("../js/physics.js");
const { add, project, scale } = require("../js/math.js");

// These input tests do not need a renderer or the application's bootstrap.
function environment() {
  const doc = { body: {}, activeElement: null }, elements = new Map();
  function element() {
    const handlers = new Map(), classes = new Set(), captures = new Set();
    return {
      open: false, hidden: false, disabled: false,
      classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
      addEventListener(type, handler) {
        if (!handlers.has(type)) handlers.set(type, []);
        handlers.get(type).push(handler);
      },
      emit(type, data = {}) {
        const event = { type, target: this, preventDefault() {}, ...data };
        for (const handler of handlers.get(type) || []) handler(event);
        return event;
      },
      focus() { doc.activeElement = this; },
      setPointerCapture(id) { captures.add(id); },
      hasPointerCapture(id) { return captures.has(id); },
      releasePointerCapture(id) { captures.delete(id); this.emit("lostpointercapture", { pointerId: id }); },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 900, bottom: 450 }),
      showModal() { this.open = true; },
      close() { this.open = false; this.emit("close"); },
      click() { this.emit("click"); }
    };
  }
  for (const id of ["space", "controls-dialog", "help-open", "help-close"]) elements.set(id, element());
  return { doc, get: id => elements.get(id) };
}

function pointer(surface, type, x = 200, y = 180, id = 1) {
  return surface.emit(type, { button: 0, pointerId: id, clientX: x, clientY: y });
}

function gestureSurface() {
  const page = environment(), canvas = page.get("space"), selected = [], followed = [], drags = [];
  const cancel = bindGestures(canvas, { orbit: (...delta) => drags.push(delta), zoomBy() {} }, {
    available: () => true, pick: () => "earth", select: id => selected.push(id), follow: id => followed.push(id)
  });
  const tap = () => { pointer(canvas, "pointerdown"); pointer(canvas, "pointerup"); };
  const doubleClick = () => canvas.emit("dblclick", { button: 0, clientX: 200, clientY: 180 });
  return { canvas, selected, followed, drags, cancel, tap, doubleClick };
}

test("a default follow view fits each globe and Saturn's whole ring envelope on tall phone screens", () => {
  const states = systemAt(START_DAYS);
  for (const aspect of [0.38, 0.48, 0.6, 1, 1.8]) {
    for (const body of bodies) {
      const camera = new OrbitCamera(aspect);
      camera.follow(body.id, states);
      const view = camera.step(8, states, aspect);
      const radius = body.radius * (body.id === "saturn" ? 2.28 : 1);
      // Cover a bounding sphere, so rotating the camera never trims the rings
      // merely because the screen is narrow. Intentional manual zoom is separate.
      for (let i = 0; i < 96; i++) {
        const y = 1 - (i + 0.5) / 48, r = Math.sqrt(1 - y * y), a = i * 2.399963;
        const point = add(states[body.id].position, scale([r * Math.cos(a), y, r * Math.sin(a)], radius));
        const p = project(point, view.matrix, 1, 1);
        assert.ok(p && p.x > 0.035 && p.x < 0.965 && p.y > 0.035 && p.y < 0.965,
          body.id + " is clipped at aspect " + aspect);
      }
      if (aspect === 1.8) {
        const originalDistance = body.radius * (body.id === "saturn" ? 15 : 10.5);
        assert.ok(Math.abs(camera.distance - originalDistance) < 1e-9, "Desktop composition should remain familiar");
      }
    }
  }
});

test("native double-click follows after two taps, but never after a drag, pinch or cancellation", () => {
  const p = gestureSurface();
  p.tap(); p.tap(); p.doubleClick();
  assert.deepEqual(p.followed, ["earth"]);
  p.followed.length = 0;

  p.tap();
  pointer(p.canvas, "pointerdown");
  pointer(p.canvas, "pointermove", 230, 180);
  pointer(p.canvas, "pointerup", 230, 180);
  p.doubleClick();
  assert.equal(p.drags.length, 1);
  assert.deepEqual(p.followed, [], "A drag's browser dblclick must not switch camera mode");

  pointer(p.canvas, "pointerdown", 180, 180, 1);
  pointer(p.canvas, "pointerdown", 220, 180, 2);
  pointer(p.canvas, "pointermove", 250, 180, 2);
  pointer(p.canvas, "pointerup", 180, 180, 1);
  pointer(p.canvas, "pointerup", 250, 180, 2);
  p.doubleClick();
  assert.deepEqual(p.followed, [], "A completed pinch must not count as two taps");

  p.tap();
  pointer(p.canvas, "pointerdown");
  pointer(p.canvas, "pointercancel");
  p.doubleClick();
  assert.deepEqual(p.followed, [], "Cancelled gestures must clear the double-click sequence");
  p.tap(); p.tap(); p.cancel(); p.doubleClick();
  assert.deepEqual(p.followed, [], "Blur/visibility cleanup must also clear a completed sequence");
  p.tap(); p.tap(); p.doubleClick();
  assert.deepEqual(p.followed, ["earth"], "A fresh pair of taps still follows normally");
});

test("a dialog closes only after the same pointer presses and releases on the backdrop", () => {
  const page = environment(), dialog = page.get("controls-dialog");
  const opener = page.get("help-open"), closer = page.get("help-close");
  dialog.getBoundingClientRect = () => ({ left: 100, top: 100, right: 500, bottom: 400 });
  const open = bindDialog(page.doc, dialog, opener, closer, closer);
  open();

  pointer(dialog, "pointerdown", 200, 180);
  pointer(dialog, "pointerup", 50, 50);
  dialog.emit("click", { clientX: 50, clientY: 50, detail: 1 });
  assert.equal(dialog.open, true, "Dragging a control out of the dialog must preserve the preview");

  pointer(dialog, "pointerdown", 50, 50);
  pointer(dialog, "pointerup", 200, 180);
  dialog.emit("click", { clientX: 200, clientY: 180, detail: 1 });
  assert.equal(dialog.open, true);

  pointer(dialog, "pointerdown", 50, 50, 1);
  pointer(dialog, "pointerup", 50, 50, 2);
  dialog.emit("click", { clientX: 50, clientY: 50, detail: 1 });
  assert.equal(dialog.open, true, "Two different touch pointers are not a backdrop click");

  pointer(dialog, "pointerdown", 50, 50);
  pointer(dialog, "pointercancel", 50, 50);
  pointer(dialog, "pointerup", 50, 50);
  dialog.emit("click", { clientX: 50, clientY: 50, detail: 1 });
  assert.equal(dialog.open, true);
  dialog.emit("click", { clientX: 0, clientY: 0, detail: 0 });
  assert.equal(dialog.open, true, "Keyboard/programmatic clicks on the dialog are not backdrop gestures");

  pointer(dialog, "pointerdown", 50, 50);
  pointer(dialog, "pointerup", 50, 50);
  dialog.emit("click", { clientX: 50, clientY: 50, detail: 1 });
  assert.equal(dialog.open, false);
  open(); closer.click();
  assert.equal(dialog.open, false, "The explicit close button still supports keyboard/programmatic activation");
});

test("map labels leave room for the enlarged corner controls", () => {
  const width = 400, height = 300;
  const points = [
    { id: "mercury", x: 325, y: 52, radius: 4, depth: 5 },
    { id: "earth", x: 249, y: 248, radius: 4, depth: 6 },
    { id: "mars", x: 340, y: 240, radius: 4, depth: 7 }
  ];
  const controls = [{ x: width - 64, y: 0, w: 64, h: 66 },
    { x: width - 158, y: height - 70, w: 158, h: 70 }];
  for (const label of labelLayout(points, "earth", width, height)) {
    for (const control of controls) {
      assert.ok(label.x + label.w <= control.x || label.x >= control.x + control.w
        || label.y + label.h <= control.y || label.y >= control.y + control.h,
      label.id + " overlaps a map control");
    }
  }
});
