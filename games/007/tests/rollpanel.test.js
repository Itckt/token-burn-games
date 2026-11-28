"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const cube = require("../js/cube.js");
const game = require("../js/streetroll.js");
const RecordingGL = require("./webgl-stub.js");
const { boot, html, root } = require("./page-harness.js");
const { memoryStorage } = require("./helpers.js");

const epoch = Date.UTC(2026,5,21,4); // Noon in Hong Kong.
function setField(page, id, value) { page.get(id).value = value; page.get(id).emit("change"); }
const choose = (page, dir) => page.get("roll-neighbours").children.find(pin => pin.getAttribute("data-dir") === dir);
function snap(page) { page.window.matchMedia = () => ({ matches: true }); }

test("the printed and 3D delivery boards share the real map credit, rules and four playable jobs", () => {
  const store = memoryStorage(), p = boot({ gl: null, storage: store, epoch });
  const cubies = p.moves();
  assert.match(html, /香港地政總署 CSDI/);
  assert.match(html, /\(c\) OpenStreetMap contributors/);
  assert.match(fs.readFileSync(path.join(root,"README.md"),"utf8"), /## Round 1 \(Codex\)[\s\S]*\(c\) OpenStreetMap contributors/);
  snap(p);
  p.click("roll-open");
  assert.equal(p.document.activeElement, p.get("roll-board"));
  assert.equal(p.get("roll-fallback").getAttribute("display"), "inline");
  assert.equal(p.get("roll-jobs").children.length, 4);
  assert.match(p.text("roll-goal"), /梳士巴利道 × 廣東道/);
  assert.equal(p.text("roll-target-face"), "R");
  const routes = ["W","WWN","WSEEE","SEENESW"];
  routes.forEach((route,i) => {
    assert.match(p.text("roll-steps"), new RegExp("最少 " + route.length + " 步"));
    const model = new game.Run(game.DELIVERIES[i]);
    for (const [step,dir] of [...route].entries()) {
      const after = game.roll(model.faces, dir)[0];
      assert.match(p.get("roll-"+dir).getAttribute("aria-label"), new RegExp(after + " 面朝上"));
      if (step % 3 === 0) p.key("Enter", choose(p,dir));
      else if (step % 3 === 1) p.key(game.DIRECTIONS[dir].key, p.get("roll-board"));
      else p.click("roll-"+dir);
      model.move(dir);
      assert.equal(p.text("roll-here"), model.node.zh);
      assert.equal(p.text("roll-up"), after);
      assert.equal(p.text("roll-metres"), Math.round(model.metres) + " m");
    }
    assert.match(p.text("roll-status"), /★★★.*簽收.*中心約 \d+ 米/);
    assert.equal(p.text("roll-stamps"), "郵戳 " + (i+1) + " / 4");
    assert.equal(p.get("roll-next").hidden, false);
    p.click("roll-next");
  });
  assert.equal(p.get("roll-dialog").open,false);
  assert.deepEqual(p.moves(), cubies);
  const reopened = boot({ gl: null, storage: store, epoch });
  reopened.click("roll-open");
  assert.equal(reopened.text("roll-stamps"), "郵戳 4 / 4");
  assert.ok(reopened.get("roll-jobs").children.every(b => b.lastElementChild.textContent === "★★★"));
});

test("rolls settle once, reject repeat input and wake neither board while idle", () => {
  const p = boot({ epoch }), gl = new RecordingGL(), canvas = p.get("roll-canvas");
  p.settle();
  let contexts = 0;
  canvas.getContext = type => { assert.equal(type,"webgl"); contexts++; return gl; };
  canvas.clientWidth = 640; canvas.clientHeight = 400;
  p.click("roll-open");
  assert.equal(contexts,1);
  assert.equal(p.get("roll-fallback").getAttribute("display"),"none");
  assert.deepEqual(gl.rect, [0,0,960,600]);
  const buffers = gl.buffers.slice(), cubeFrames = p.getGL().frames;
  assert.equal(buffers.length, 2);
  assert.equal(gl.draws.length,2);
  assert.deepEqual(gl.programs[0].uniforms.uSky, [1,0,0]);
  const home = gl.draws[1].model;
  p.key("ArrowLeft", p.get("roll-board"), { repeat:true });
  assert.equal(p.frames.size,0);
  p.key("ArrowLeft", p.get("roll-board"));
  assert.equal(p.frames.size,1);
  assert.equal(p.get("roll-next").hidden,true);
  p.key("ArrowRight", p.get("roll-board"));
  p.get("roll-E").emit("click");
  p.frame(160);
  assert.ok(gl.draws[1].model[12] < home[12] && gl.draws[1].model[13] > home[13]);
  assert.equal(p.get("roll-next").hidden,true);
  p.frame(161);
  assert.equal(p.text("roll-metres"),"122 m");
  assert.match(p.text("roll-steps"),/^1 步/);
  assert.equal(p.frames.size,0);
  const atRest = gl.frames;
  p.frame(2000);
  assert.equal(gl.frames,atRest);
  assert.equal(p.getGL().frames,cubeFrames);
  assert.equal(gl.buffers.length,buffers.length);
  assert.equal(gl.draws.length,2);
  assert.ok(gl.draws.every(d => d.mode === gl.TRIANGLES && d.count % 3 === 0));
  p.click("roll-next");
  assert.equal(gl.buffers.length,3,"the second district only adds one static city buffer");
  p.get("roll-jobs").children[0].click();
  assert.equal(gl.buffers.length,3);
});

test("a wrong-face arrival is recoverable and hints, undo and retry keep honest stars", () => {
  const store = memoryStorage(), p = boot({ epoch, storage: store, gl: null });
  snap(p); p.click("roll-open"); p.get("roll-jobs").children[3].click();
  const model = new game.Run(game.DELIVERIES[3]);
  for (const dir of "ESE") { p.click("roll-"+dir); model.move(dir); }
  assert.equal(p.get("roll-status").getAttribute("data-kind"),"miss");
  assert.match(p.text("roll-status"), /收件要 U/);
  assert.equal(p.get("roll-next").hidden,true);
  assert.equal(p.text("roll-stamps"),"郵戳 0 / 4");
  p.click("roll-undo"); model.undo();
  assert.equal(p.text("roll-here"),model.node.zh);
  assert.equal(p.text("roll-metres"),Math.round(model.metres) + " m");
  while (!model.won) {
    const dir = model.hint();
    p.click("roll-hint");
    assert.equal(p.get("roll-"+dir).getAttribute("data-hint"),"true");
    assert.match(choose(p,dir).className, /hinted/);
    p.click("roll-"+dir); model.move(dir);
  }
  assert.match(p.text("roll-status"), /^★☆☆/);
  p.click("roll-retry");
  for (const dir of "SEENESW") p.click("roll-"+dir);
  assert.match(p.text("roll-status"), /^★★★/);
  p.click("roll-retry");
  p.click("roll-hint");
  for (const dir of "SEENESW") p.click("roll-"+dir);
  assert.match(p.text("roll-status"), /^★☆☆/);
  assert.equal(p.get("roll-jobs").children[3].lastElementChild.textContent,"★★★");
});

test("closing, switching jobs and backgrounding mid-roll keep one landing and one stamp", () => {
  const p = boot({ epoch, gl:null });
  p.click("roll-open"); p.click("roll-W"); p.frame(75);
  p.click("roll-close");
  p.settle();
  assert.equal(p.document.activeElement, p.get("roll-open"));
  p.click("roll-open");
  assert.equal(p.text("roll-stamps"),"郵戳 1 / 4");
  assert.match(p.text("roll-status"), /今次開啟/);
  p.click("roll-next"); p.click("roll-W"); p.frame(80);
  p.get("roll-jobs").children[2].click();
  p.get("roll-jobs").children[1].click();
  assert.match(p.text("roll-steps"),/^1 步/);
  p.click("roll-W");
  p.document.hidden = true; p.document.emit("visibilitychange");
  assert.equal(p.frames.size,0);
  p.frame(120000);
  p.document.hidden = false; p.document.emit("visibilitychange"); p.settle();
  assert.match(p.text("roll-steps"),/^2 步/);
  p.click("roll-N"); p.settle();
  assert.equal(p.text("roll-stamps"),"郵戳 2 / 4");
  p.get("roll-dialog").emit("cancel");
  assert.equal(p.get("roll-dialog").open,false);
});

test("the atlas retains a cube turn in flight, ignores cube shortcuts and respects timed trials", () => {
  const p = boot({ epoch, gl:null });
  const before = p.moves();
  p.key("F",p.canvas); p.frame(0); p.frame(70);
  p.click("roll-open");
  for (const key of ["u","s","2"," ","z"]) p.key(key,p.get("roll-board"));
  p.frame(10000);
  assert.deepEqual(p.moves(),before);
  assert.equal(p.workers.length,0);
  p.click("roll-close"); p.settle();
  assert.deepEqual(p.moves(),[...before,"F"]);
  p.click("trial-start");
  assert.equal(p.get("roll-open").disabled,true);
  p.get("roll-open").emit("click");
  assert.equal(p.get("roll-dialog").open,false);
});

test("context loss falls back mid-roll and restoration reuses the current street, face and scene light", () => {
  const p = boot({ epoch }), canvas = p.get("roll-canvas");
  let gl = new RecordingGL();
  canvas.getContext = () => gl;
  setField(p,"world-time","23:00"); setField(p,"world-weather","rain");
  p.click("roll-open");
  assert.deepEqual(gl.programs[0].uniforms.uSky, [0,0,1]);
  assert.match(p.text("roll-sky"), /23:00 HKT.*夜景.*雨/);
  p.click("roll-W"); p.frame(100);
  assert.ok(canvas.emit("webglcontextlost").defaultPrevented);
  assert.equal(p.get("roll-fallback").getAttribute("display"),"inline");
  p.settle();
  assert.equal(p.text("roll-up"),"R");
  gl = new RecordingGL(); canvas.emit("webglcontextrestored");
  assert.equal(p.get("roll-fallback").getAttribute("display"),"none");
  assert.equal(gl.draws.length,2);
  assert.equal(p.frames.size,0);
  assert.equal(p.text("roll-stamps"),"郵戳 1 / 4");
});

test("restricted storage and reduced motion still permit immediate delivery and preserve the session best", () => {
  const store = { getItem() { throw Error("denied"); }, setItem() { throw Error("denied"); } };
  const p = boot({ epoch, gl:null, storage:store });
  p.settle(); snap(p); p.click("roll-open"); p.click("roll-W");
  assert.equal(p.frames.size,0);
  assert.equal(p.text("roll-up"),"R");
  assert.match(p.text("roll-status"), /★★★.*今次開啟/);
  p.click("roll-retry"); p.click("roll-hint"); p.click("roll-W");
  assert.equal(p.get("roll-jobs").children[0].lastElementChild.textContent,"★★★");
});

test("learning cues light only the requested layer on the real 3D cube and follow committed turns", () => {
  const p = boot({ epoch, tutorial:true }); p.settle();
  const pieces = cube.create(), gl = p.getGL();
  function check(move) {
    const spec = cube.FACE[move[0]];
    assert.equal(p.get("cube-cue").hidden,false);
    assert.equal(p.text("cube-cue-move"),move.replace("'","′"));
    assert.deepEqual(gl.draws.slice(1).map(d=>d.cue), pieces.map(piece=>Number(piece.pos[spec.axis] === spec.side)));
  }
  for (const move of ["R","R'","U2","U2"]) {
    check(move);
    p.click("tour-action"); p.settle(); cube.apply(pieces,[move]);
  }
  assert.equal(p.get("cube-cue").hidden,true);
  assert.ok(gl.draws.slice(1).every(d=>d.cue === 0));
  p.click("tour-action"); p.click("challenge-hint"); p.settle();
  assert.equal(p.text("cube-cue-move"),"R′");
  assert.equal(gl.draws.filter(d=>d.cue === 1).length,9);
});

test("explicit sky changes relight the cube and its floor in a single frame while the solar clock stays idle", () => {
  const solar = require("../js/environment.js").getSolar(6,21);
  const dawn = Date.UTC(2026,5,21,-8,solar.rise-1);
  const p = boot({ epoch:dawn }), gl = p.getGL(); p.settle();
  const initial = gl.programs[0].uniforms.uSky.slice(), awake = gl.frames;
  assert.ok(initial[0] > 0 && initial[0] < 1);
  p.frame(60000);
  assert.equal(gl.frames,awake);
  p.click("sticker-letters"); p.settle();
  assert.ok(gl.programs[0].uniforms.uSky[0] > initial[0], "the next normal draw samples the new dawn light");
  const old = gl.frames;
  setField(p,"world-time","23:00"); setField(p,"world-weather","rain");
  assert.equal(p.settle(),1);
  assert.equal(gl.frames,old+1);
  for (const program of gl.programs) assert.deepEqual(program.uniforms.uSky,[0,0,1]);
  p.click("world-now"); p.settle();
  assert.ok(gl.programs[0].uniforms.uSky[0] > 0);
  assert.equal(p.frames.size,0);
});

test("returning players start at the first missing postmark and valid improvements from another tab appear", () => {
  const store = memoryStorage(), prefix = "twistlab.kowloonroll.v1.";
  store.setItem(prefix+"clocktower","2");
  store.setItem(prefix+"theatre","bad");
  const p = boot({ epoch, gl:null, storage:store });
  p.click("roll-open");
  assert.equal(p.text("roll-job"),"戲院開鑼");
  assert.equal(p.text("roll-stamps"),"郵戳 1 / 4");
  store.setItem(prefix+"clocktower","3"); p.window.emit("storage",{key:prefix+"clocktower"});
  assert.equal(p.get("roll-jobs").children[0].lastElementChild.textContent,"★★★");
  store.setItem(prefix+"clocktower","1"); p.window.emit("storage",{key:prefix+"clocktower"});
  assert.equal(p.get("roll-jobs").children[0].lastElementChild.textContent,"★★★");
  assert.equal(p.text("roll-job"),"戲院開鑼");
});
