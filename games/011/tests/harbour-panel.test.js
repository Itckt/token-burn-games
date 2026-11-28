"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createPage } = require("./support/page");
const { BEST_KEY } = require("../js/harbour-panel");
const { route } = require("../js/harbour-voyage");
const chart = require("../js/harbour-chart");
const label = (p,id) => p.get(id).textContent;
const point = pointerId => ({pointerId,button:0});

function depart(p, mode) {
  p.get("harbour-"+mode).click(); p.get("harbour-start").click(); p.step();
  assert.equal(p.get("harbour-brief").hidden,true);
  assert.equal(p.get("harbour-console").hidden,false);
  assert.equal(p.doc.activeElement,p.get("harbour-canvas"));
}

function sailTo(p, mark) {
  const box=p.get("harbour-chart-box").getBoundingClientRect();
  const [x,y]=chart.pixel(chart.fit(box.width,box.height),mark.x,mark.z);
  const aim=()=>p.get("harbour-chart").fire("pointerdown",{...point(31),clientX:x,clientY:y});
  aim(); p.run(26,1000/30);
  const power=p.data("helm","power"), brake=p.data("helm","brake");
  power.fire("pointerdown",point(1));
  for (let i=0;i<1200 && p.get("harbour-overlay").hidden;i++) {
    if (i%9===0) aim();
    if (Number.parseFloat(label(p,"harbour-range"))<=13 && power.hasPointerCapture(1)) {
      power.fire("pointerup",point(1)); brake.fire("pointerdown",point(2));
    }
    p.step(1000/30);
  }
  assert.equal(p.get("harbour-overlay").hidden,false);
  assert.equal(power.hasPointerCapture(1),false);
  assert.equal(brake.hasPointerCapture(2),false);
}

test("a first-visit watch can be steered, sampled, scored, archived and replayed through visible controls", () => {
  const items=new Map(), storage={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)};
  const p=createPage({welcome:true,storage,noWebGL:true});
  depart(p,"watch");
  assert.equal(p.get("harbour-stage").dataset.view,"chart");
  assert.equal(label(p,"harbour-time"),"餘時 1:30");
  const staticPaints=p.get("harbour-chart-base").getContext("2d").calls;
  for (const [i,mark] of route.entries()) {
    assert.match(label(p,"harbour-order"),new RegExp(mark.name));
    sailTo(p,mark);
    assert.ok(p.get("harbour-chart-base").getContext("2d").calls>=staticPaints);
    assert.match(label(p,"harbour-log-"+i),new RegExp(mark.name));
    assert.match(label(p,"harbour-radio"),new RegExp(mark.record.stationName));
    assert.ok(label(p,"harbour-radio").includes(mark.record.value.toFixed(mark.record.digits)+" "+mark.record.unit));
    assert.equal(p.get("harbour-log").hidden,false);
    assert.equal(p.doc.activeElement,p.get("harbour-continue"));
    const held=label(p,"harbour-time"), score=label(p,"harbour-score");
    p.step(120000);
    assert.equal(label(p,"harbour-time"),held); assert.equal(label(p,"harbour-score"),score);
    if (i<2) {
      p.get("harbour-continue").click(); p.step();
      assert.equal(p.get("harbour-overlay").hidden,true);
    }
  }
  assert.match(label(p,"harbour-overlay-title"),/三個浮標收齊/);
  const score=Number.parseInt(label(p,"harbour-score"),10);
  assert.ok(score>=150 && score<=300); assert.deepEqual(JSON.parse(items.get(BEST_KEY)),{practice:0,watch:score});
  p.get("harbour-continue").click(); p.step();
  assert.match(label(p,"harbour-order"),/天星碼頭/); assert.match(label(p,"harbour-score"),/^0 /);
  p.get("welcome-close").click(); p.step();
  assert.equal(p.get("welcome-dialog").open,false); assert.equal(p.frames.size,0);
  const returning=createPage({storage,noWebGL:true});
  returning.get("harbour-open").click(); returning.get("harbour-watch").click();
  assert.ok(label(returning,"harbour-best").includes(score+" / 300"));
  returning.get("welcome-reality").click();
  assert.equal(returning.doc.body.dataset.scene,"reality");
});

test("holding two helm buttons, cancelling a touch and pausing releases input without spending watch time", () => {
  const p=createPage({reducedMotion:true,storageDenied:true});
  p.get("harbour-open").click(); depart(p,"watch");
  const power=p.data("helm","power"), right=p.data("helm","right");
  power.fire("pointerdown",point(1)); right.fire("pointerdown",point(2)); p.run(20,20);
  assert.ok(Number.parseFloat(label(p,"harbour-speed"))>5);
  right.fire("pointercancel",point(2)); assert.equal(power.dataset.down,"true"); assert.equal(right.dataset.down,"false");
  p.key("ArrowUp"); p.win.fire("blur"); p.step();
  assert.equal(power.hasPointerCapture(1),false); assert.match(label(p,"harbour-overlay-title"),/暫停/);
  const held=label(p,"harbour-time"); p.step(90000); assert.equal(label(p,"harbour-time"),held);
  assert.equal(p.frames.size,0); assert.equal(p.get("signal").value,"5");
  p.win.fire("focus"); p.key("p"); p.step(); p.run(12,20);
  assert.equal(power.dataset.down,"false"); assert.equal(p.get("harbour-overlay").hidden,true);
  p.key("Escape"); p.step(); assert.equal(p.get("welcome-dialog").open,true);
  p.get("harbour-continue").click(); p.step(); p.doc.hidden=true; p.doc.fire("visibilitychange");
  p.step(40000); p.doc.hidden=false; p.doc.fire("visibilitychange"); p.step();
  assert.match(label(p,"harbour-overlay-title"),/暫停/);
  p.get("harbour-continue").click(); p.step();
  p.win.fire("pagehide",{persisted:true}); assert.equal(p.frames.size,0); p.step(90000);
  p.win.fire("pageshow",{persisted:true}); p.step();
  assert.match(label(p,"harbour-overlay-title"),/暫停/);
  p.get("harbour-continue").click(); p.step(); p.step(100000);
  assert.match(label(p,"harbour-overlay-title"),/時間到/); assert.equal(p.get("harbour-log").hidden,true);
  p.get("harbour-menu").click(); assert.equal(p.get("harbour-brief").hidden,false);
  assert.match(label(p,"harbour-best"),/本頁紀錄/);
  p.get("welcome-explore").click(); p.step(); assert.equal(p.frames.size,0);
});

test("the WebGL voyage changes camera, survives context loss and restores the laboratory at its saved time", () => {
  const p=createPage({actualGraphics:true}); p.step(); p.run(4);
  const labTime=p.last().time;
  p.get("harbour-open").click(); p.step();
  assert.equal(p.get("harbour-stage").dataset.view,"3d");
  assert.equal(p.get("harbour-camera").hidden,false);
  p.get("harbour-camera").click(); p.step();
  assert.equal(p.get("harbour-camera").getAttribute("aria-pressed"),"true");
  assert.equal(p.get("harbour-road").hidden,false);
  depart(p,"practice");
  const oldFrames=p.log.rendered.length;
  p.key("w"); p.run(6,30); p.doc.fire("keyup",{key:"w"});
  assert.equal(p.log.rendered.length,oldFrames); assert.ok(p.harbourGL.draws.length>=8);
  const canvas=p.get("harbour-canvas");
  assert.equal(canvas.fire("webglcontextlost").defaultPrevented,true);
  p.step(); assert.equal(p.get("harbour-stage").dataset.view,"chart");
  assert.match(label(p,"harbour-overlay-title"),/暫停/);
  assert.ok(p.harbourGL.resources.every(r=>r.deleted));
  const held=label(p,"harbour-range"); canvas.fire("webglcontextrestored"); p.step();
  assert.equal(p.get("harbour-stage").dataset.view,"3d");
  assert.equal(label(p,"harbour-range"),held); assert.equal(p.frames.size,0);
  p.get("welcome-close").click(); p.step();
  assert.equal(p.last().time,labTime);
  p.step(20); assert.ok(p.last().time>labTime);
  p.win.fire("pagehide",{persisted:false});
  assert.equal(p.frames.size,0); assert.ok(p.harbourGL.resources.every(r=>r.deleted));
});

test("the two live missions cannot be started through each other's controls", () => {
  const p=createPage();
  p.get("play-rain").click(); p.step(); p.step(2000);
  p.get("tutorial-open").click(); p.step();
  assert.equal(p.get("harbour-start").disabled,true); assert.match(label(p,"harbour-best"),/目前風場任務/);
  p.step(30000); assert.equal(Number.parseFloat(label(p,"play-time")),58);
  p.get("welcome-start").click(); p.step(); p.step(1000);
  assert.equal(Number.parseFloat(label(p,"play-time")),57);
  p.get("play-exit").click(); p.get("harbour-open").click();
  assert.equal(p.get("harbour-start").disabled,false);
});

test("the entry and Round 1 notes credit both the supplied geography and the requested mapping community", () => {
  const root=path.join(__dirname,"..");
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"), notes=fs.readFileSync(path.join(root,"README.md"),"utf8");
  const round=notes.split("## Round 1 (Codex)")[1];
  for (const section of [html.match(/<footer class="hb-credit">([\s\S]+?)<\/footer>/)[1],round]) {
    assert.match(section,/CSDI/); assert.ok(section.includes("(c) OpenStreetMap contributors"));
  }
});
