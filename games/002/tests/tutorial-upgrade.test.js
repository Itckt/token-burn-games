"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {boot} = require("./offline-page.js");
const {near} = require("./round.js");

function begin(p) {
  p.id("practice-start").emit("click");
  p.frame(2);
  const g=p.matches.at(-1);
  assert.equal(g.practice,true);
  assert.equal(g.phase,"playing");
  assert.equal(g.bots,false);
  assert.equal(p.id("coach").hidden,false);
  return g;
}
function expectStep(p,n) {
  assert.match(p.id("coach-step").textContent,new RegExp(" " + n + " / 6$"));
}
function cannotAdvance(p,n) {
  assert.equal(p.id("coach-next").disabled,true);
  // The handler also guards progress if a disabled button is dispatched directly.
  p.id("coach-next").emit("click");
  p.frame(2);
  expectStep(p,n);
}
function next(p,n) {
  assert.equal(p.id("coach-next").disabled,false);
  p.id("coach-next").emit("click");
  p.frame(2);
  if (n<6) expectStep(p,n+1);
}
function skip(p) {
  p.id("coach-skip").emit("click");
  p.frame(2);
}
function aimAt(p,a) {
  return p.views.at(-1).locate(a.x,1.2,a.z);
}
function equipCustom(p) {
  p.id("edit-deck").emit("click");
  const cards=()=>p.id("dialog-content").querySelectorAll(".editor-card");
  cards().find(b=>b.dataset.card==="bank").emit("click");
  p.id("dialog-content").querySelectorAll(".editor-slot")[2].emit("click");
  cards().find(b=>b.dataset.card==="haul").emit("click");
  p.action("Equip deck");
  p.frame();
}
function restoredLoadout(g) {
  assert.deepEqual(Array.from(g.deck.hand),["bank","patch"]);
  assert.equal(g.deck.reserve,"haul");
}

test("all six practice drills complete through real keyboard, pointer, projectile and return events", () => {
  const p=boot();
  p.id("pick-relay").emit("click");
  const g=begin(p), player=g.actors[0], target=g.actors[3];
  cannotAdvance(p,1);
  p.key("KeyD"); p.frame(49); p.up("KeyD");
  assert.match(p.id("coach-progress").textContent,/做到/);
  next(p,1);

  cannotAdvance(p,2);
  const miss=p.views.at(-1).locate(-3.5,0,-6.5);
  p.pointer("pointerdown",miss.x,miss.y); p.pointer("pointerup",miss.x,miss.y); p.frame(35);
  assert.equal(p.id("coach-next").disabled,true);
  const head=aimAt(p,target);
  p.pointer("pointerdown",head.x,head.y); p.frame(55); p.pointer("pointerup",head.x,head.y);
  assert.ok(g.events.filter(e=>e.type==="hit" && e.source===0 && e.victim===3).length>=2);
  next(p,2);

  cannotAdvance(p,3);
  p.key("KeyD"); p.key("Space"); p.frame(3); p.up("KeyD");
  assert.ok(g.events.some(e=>e.type==="dash" && e.source===0));
  next(p,3);

  cannotAdvance(p,4);
  p.key("KeyD"); p.frame(24); p.up("KeyD");
  p.key("KeyE"); p.frame(2);
  assert.ok(g.events.some(e=>e.type==="hit" && e.source===0 && e.damage===p.api.game.RULES.pulseDamage));
  next(p,4);

  cannotAdvance(p,5);
  p.key("Digit1"); p.frame(2);
  assert.equal(g.deck.energy,1);
  assert.equal(g.deck.hand[0],"net");
  next(p,5);

  cannotAdvance(p,6);
  let waited=0;
  while (!g.shots.some(s=>s.team===1) && waited++<180) p.frame();
  assert.ok(g.shots.some(s=>s.team===1),"the drill fires a real incoming bolt");
  while (g.shots.find(s=>s.team===1)?.x-player.x>5.4 && waited++<240) p.frame();
  p.key("KeyF"); p.frame(25);
  assert.ok(player.returns>=1);
  assert.equal(g.chain.progress,1);
  next(p,6);
  assert.equal(p.id("dialog-title").textContent,"碼頭熱身完成");
  assert.match(p.id("dialog-content").textContent,/完成咗 6 個練習/);
  assert.doesNotMatch(p.id("dialog-content").textContent,/略過咗/);
  assert.equal(p.id("coach").hidden,true);
  assert.equal(g.phase,"paused");
  p.action("開始正式比賽"); p.frame(2);
  const match=p.matches.at(-1);
  assert.equal(match.mode,"relay");
  assert.equal(match.phase,"playing");
  assert.ok(!match.practice);
  assert.equal(match.target,p.api.relay.RULES.target);
  assert.equal(match.actors[0].returns,0);
  assert.equal(match.chain.progress,0);
});

test("skipping all drills reports zero completions, including the last skip, and preserves the selected deck", () => {
  const p=boot();
  p.id("pick-freight").emit("click"); p.frame();
  equipCustom(p);
  const g=begin(p);
  assert.deepEqual(Array.from(g.deck.hand),["fork","patch"],"practice supplies its teaching deck");
  for (let n=1;n<=6;n++) { expectStep(p,n); skip(p); }
  assert.match(p.id("dialog-content").textContent,/完成咗 0 個練習，略過咗 6 個/);
  assert.equal(g.phase,"paused");
  assert.doesNotThrow(()=>p.frame(5));
  p.action("開始正式比賽"); p.frame(2);
  const match=p.matches.at(-1);
  assert.equal(match.mode,"freight");
  restoredLoadout(match);
  assert.equal(match.phase,"playing");
  assert.equal(match.target,p.api.freight.RULES.target);
  assert.ok(match.actors.every(a=>a.hp===100));
  assert.ok(!match.practice);
});

test("a completed exercise counts honestly even when its skip button is used to continue", () => {
  const p=boot(); begin(p);
  p.key("KeyD"); p.frame(49); p.up("KeyD");
  assert.equal(p.id("coach-next").disabled,false);
  for (let i=0;i<6;i++) skip(p);
  assert.match(p.id("dialog-content").textContent,/完成咗 1 個練習，略過咗 5 個/);
});

test("practice has no autonomous crew combat and restores health after actual training shots", () => {
  const p=boot(), g=begin(p), player=g.actors[0];
  const positions=g.actors.map(a=>[a.x,a.z]);
  p.frame(180);
  assert.deepEqual(g.actors.map(a=>[a.x,a.z]),positions);
  assert.ok(g.actors.every(a=>a.shots===0));
  assert.equal(g.elapsed>2,true);
  for (let i=0;i<5;i++) skip(p);
  p.frame(230);
  assert.ok(g.actors[3].shots>=1);
  assert.ok(g.events.some(e=>e.type==="hit" && e.victim===0),"incoming practice fire really connects");
  assert.equal(player.hp,100);
  assert.equal(player.deaths,0);
  assert.equal(player.respawn,0);
  assert.equal(p.id("hp-current").textContent,"100");
  assert.equal(p.id("health-warning").hidden,true);
  assert.equal(p.id("coach-next").disabled,true,"taking damage does not satisfy the return drill");
  assert.ok(g.actors.filter(a=>a.id!==3).every(a=>a.shots===0));
});

test("pause, hidden tabs and graphics recreation keep the current drill and walking progress", () => {
  const p=boot(), g=begin(p);
  p.key("KeyD"); p.frame(14); p.up("KeyD");
  const progress=p.id("coach-progress").textContent, position=[g.actors[0].x,g.actors[0].z];
  assert.match(progress,/\/ 3 米/);
  p.key("Escape");
  const paused=JSON.stringify(g);
  p.frame(20,1000);
  assert.equal(JSON.stringify(g),paused);
  p.action("Return to yard"); p.frame(3);
  assert.equal(p.id("coach-progress").textContent,progress);
  p.doc.hidden=true; p.doc.emit("visibilitychange");
  const clock=g.elapsed;
  p.frame(2,5000);
  p.doc.hidden=false; p.doc.emit("visibilitychange"); p.frame();
  near(g.elapsed,clock);
  assert.equal(g.phase,"paused");
  p.action("Return to yard"); p.frame(2);
  const views=p.views.length;
  p.id("arena").emit("webglcontextlost"); p.frame(2,10000);
  p.id("arena").emit("webglcontextrestored"); p.frame();
  assert.equal(p.views.length,views+1);
  assert.equal(g.phase,"paused");
  assert.equal(p.matches.at(-1),g);
  expectStep(p,1);
  assert.equal(p.id("coach-progress").textContent,progress);
  p.action("Return to yard"); p.frame(3);
  assert.deepEqual([g.actors[0].x,g.actors[0].z],position);
  p.key("KeyD"); p.frame(35); p.up("KeyD");
  assert.equal(p.id("coach-next").disabled,false);
});

test("leaving practice and restarting it preserve the original mode and equipped loadout", () => {
  const p=boot();
  p.id("pick-signal").emit("click"); p.frame(); equipCustom(p);
  const first=begin(p);
  skip(p); skip(p);
  p.key("Escape"); p.action("Restart round"); p.frame(2);
  const restarted=p.matches.at(-1);
  assert.notEqual(first,restarted);
  expectStep(p,1);
  assert.equal(restarted.phase,"playing");
  p.id("coach-exit").emit("click"); p.frame(2);
  const lobby=p.matches.at(-1);
  assert.equal(lobby.mode,"signal");
  assert.equal(lobby.phase,"ready");
  assert.equal(lobby.elapsed,0);
  assert.equal(p.id("coach").hidden,true);
  assert.equal(p.id("deployment").hidden,false);
  restoredLoadout(lobby);
  assert.ok(!lobby.practice);
  assert.ok(lobby.actors.every(a=>a.hp===100 && !a.shots && !a.damage));
});

test("a finished practice result survives graphics recovery and has a valid route back to the lobby", () => {
  const p=boot(); p.id("pick-relay").emit("click"); p.frame();
  begin(p);
  for (let i=0;i<6;i++) skip(p);
  const result=p.id("dialog-content").textContent;
  p.id("arena").emit("webglcontextlost");
  p.id("arena").emit("webglcontextrestored");
  assert.doesNotThrow(()=>p.frame(2));
  assert.equal(p.id("dialog-title").textContent,"碼頭熱身完成");
  assert.equal(p.id("dialog-content").textContent,result);
  p.action("返回揀模式"); p.frame(2);
  assert.equal(p.matches.at(-1).mode,"relay");
  assert.equal(p.matches.at(-1).phase,"ready");
  assert.equal(p.id("deployment").hidden,false);
});
