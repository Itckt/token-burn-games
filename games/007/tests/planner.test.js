"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const cube = require("../js/cube.js");
const solver = require("../js/solver.js");
const { Session } = require("../js/session.js");
const source = fs.readFileSync(path.join(__dirname, "../js/planner.js"), "utf8");

// Exercise the actual controller against the real cube model, with only the
// worker transport and wall-clock timers replaced. No test waits eight seconds.
function setup() {
  let time = 0, nextTimer = 0, nextURL = 0, changes = 0;
  const timers = new Map(), workers = [], urls = new Map();
  const window = {
    setTimeout(callback, delay) {
      timers.set(++nextTimer, { callback, due: time + delay });
      return nextTimer;
    },
    clearTimeout(id) { timers.delete(id); }
  };
  class Worker {
    constructor(url) { this.url = url; this.requests = []; workers.push(this); }
    postMessage(job) { this.requests.push(structuredClone(job)); }
    terminate() { this.terminated = true; }
    reply(data) { this.onmessage({ data }); }
    fail() { this.onerror({ preventDefault() {} }); }
  }
  const URL = {
    createObjectURL(blob) { const url = "blob:test/" + ++nextURL; urls.set(url, blob); return url; },
    revokeObjectURL(url) { urls.delete(url); }
  };
  const context = vm.createContext({ window, Worker, Blob, URL, TwistCube: cube, TwistSolver: solver });
  new vm.Script(source, { filename: "js/planner.js" }).runInContext(context);
  const session = new Session(cube.STARTER, () => time);
  const planner = context.createTwistPlanner(session, () => changes++);
  function advance(milliseconds) {
    time += milliseconds;
    for (const [id, timer] of [...timers]) {
      if (timer.due > time || !timers.has(id)) continue;
      timers.delete(id);
      timer.callback();
    }
  }
  return { session, planner, timers, workers, urls, advance, get changes() { return changes; } };
}

test("a silent solver falls back at eight seconds to a verified route and retires its worker", () => {
  const p = setup();
  p.planner.request();
  const worker = p.workers[0], { ticket } = worker.requests[0];
  assert.equal(p.session.mode, "planning");
  assert.equal(p.timers.size, 1);
  p.advance(7999);
  assert.equal(p.session.mode, "planning");
  p.advance(1);
  assert.equal(p.session.mode, "solving");
  assert.equal(p.timers.size, 0);
  assert.equal(p.urls.size, 0);
  assert.equal(worker.terminated, true);
  assert.deepEqual(p.session.plan, cube.simplify(cube.inverseSequence(cube.STARTER)));
  const revision = p.session.revision;
  worker.reply({ ticket, moves: ["R"] });
  assert.equal(p.session.revision, revision, "a late worker cannot replace the fallback");
  p.session.tick(10000);
  assert.equal(p.session.solved, true);
});

test("a successful worker reply cancels its deadline and remains reusable for the next request", () => {
  const p = setup();
  p.planner.request();
  const worker = p.workers[0], { ticket } = worker.requests[0];
  const queuedTimeout = [...p.timers.values()][0].callback;
  worker.reply({ ticket, moves: cube.inverseSequence(cube.STARTER) });
  assert.equal(p.timers.size, 0);
  p.session.tick(10000);
  p.session.manual("F");
  p.session.tick(190);
  p.planner.request();
  const secondTicket = worker.requests[1].ticket;
  assert.notEqual(secondTicket, ticket);
  assert.equal(p.workers.length, 1);
  queuedTimeout(); // Simulate a canceled callback already queued by the browser.
  assert.equal(p.session.mode, "planning");
  assert.equal(p.timers.size, 1);
  assert.equal(worker.terminated, undefined);
  worker.reply({ ticket: secondTicket, moves: ["F'"] });
  assert.equal(p.timers.size, 0);
  p.advance(30000);
  p.session.tick(1000);
  assert.equal(p.session.solved, true);
});

test("release and reset cancel deadlines, and a stale callback cannot change the replacement cube", () => {
  const p = setup();
  p.planner.request();
  const worker = p.workers[0], { ticket } = worker.requests[0];
  const queuedTimeout = [...p.timers.values()][0].callback;
  p.planner.release();
  p.session.load(["B2"], "Replacement");
  assert.equal(p.timers.size, 0);
  assert.equal(p.urls.size, 0);
  assert.equal(worker.terminated, true);
  queuedTimeout();
  worker.reply({ ticket, moves: cube.inverseSequence(cube.STARTER) });
  p.advance(8000);
  assert.equal(p.session.mode, "idle");
  assert.deepEqual(p.session.history, ["B2"]);
  assert.equal(p.changes, 1);

  p.planner.request();
  const currentTimeout = [...p.timers.values()][0].callback;
  p.session.reset(); // Even an external reset that omits release must be harmless.
  currentTimeout();
  assert.equal(p.timers.size, 0);
  assert.equal(p.session.solved, true);
  assert.equal(p.session.mode, "idle");
});

test("stale replies do not cancel the current deadline, and worker errors clear it before fallback", () => {
  const p = setup();
  p.planner.request();
  const worker = p.workers[0], { ticket } = worker.requests[0];
  worker.reply({ ticket: ticket - 1, moves: cube.inverseSequence(cube.STARTER) });
  assert.equal(p.session.mode, "planning");
  assert.equal(p.timers.size, 1);
  worker.fail();
  assert.equal(p.session.mode, "solving");
  assert.equal(p.timers.size, 0);
  const revision = p.session.revision;
  p.advance(8000);
  assert.equal(p.session.revision, revision);
  p.session.tick(10000);
  assert.equal(p.session.solved, true);
});
