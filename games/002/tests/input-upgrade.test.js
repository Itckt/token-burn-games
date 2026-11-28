"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../src/game.js");
const {Controls, bufferTime} = require("../src/controls.js");
const {round, place} = require("./round.js");
const {boot} = require("./offline-page.js");

function tick(g, keys, aim=[4,0,0], dt=G.RULES.step) {
  const input = keys.sample(0,aim,g,dt);
  G.step(g,input,dt);
  return input;
}
function advance(g, keys, count) {
  for (let i=0; i<count; i++) tick(g,keys);
}

test("a released click just before the driver is ready survives until one successful shot", () => {
  const g=round(), keys=new Controls(), player=g.actors[0];
  place(player,0,0);
  player.fireCd=0.06;
  keys.trigger(); keys.held=false;
  for (let i=0; i<3; i++) {
    assert.equal(tick(g,keys).fire,false);
    assert.ok(keys.tap,"keep the original click aim while its shot waits");
  }
  const fired=tick(g,keys);
  assert.equal(fired.fire,true);
  assert.equal(keys.tap,false);
  assert.equal(player.shots,1);
  advance(g,keys,40);
  assert.equal(player.shots,1,"one tap cannot become continuous fire");
});

test("dash and pulse accept a near-ready edge once and never retrigger from a held key", () => {
  for (const [code,cooldown,kind] of [["Space","dashCd","dash"],["KeyE","pulseCd","pulse"]]) {
    const g=round(), keys=new Controls(), player=g.actors[0];
    place(player,0,0);
    player[cooldown]=0.07;
    keys.press(code);
    advance(g,keys,8);
    assert.equal(g.events.filter(e=>e.type===kind).length,1);
    advance(g,keys,420);
    assert.equal(g.events.filter(e=>e.type===kind).length,1,"no new key edge, no second ability");
  }
});

test("early requests expire within the grace window instead of firing on a later cooldown cycle", () => {
  for (const [code,cooldown,kind] of [[null,"fireCd","shot"],["Space","dashCd","dash"],["KeyE","pulseCd","pulse"]]) {
    const g=round(), keys=new Controls(), player=g.actors[0];
    player[cooldown]=bufferTime+0.08;
    if (code) keys.press(code); else { keys.trigger(); keys.held=false; }
    advance(g,keys,30);
    assert.equal(g.events.filter(e=>e.type===kind).length,0);
    assert.equal(keys.tap || keys.dash || keys.pulse,false);
    if (code) keys.press(code); else { keys.trigger(); keys.held=false; }
    tick(g,keys);
    assert.equal(g.events.filter(e=>e.type===kind).length,1,"a fresh ready press still works");
  }
});

test("pause, death, a carrier lock and clear discard buffered skills before they can leak", () => {
  for (const invalid of ["paused","dead","clear"]) {
    const g=round(), keys=new Controls(), player=g.actors[0];
    player.fireCd=player.dashCd=player.pulseCd=0.06;
    keys.trigger(); keys.held=false; keys.press("Space"); keys.press("KeyE");
    if (invalid==="paused") G.pause(g);
    if (invalid==="dead") player.hp=0;
    if (invalid==="clear") keys.clear();
    const input=keys.sample(0,[4,0,0],g);
    assert.equal(input.fire || input.dash || input.pulse,false);
    assert.equal(keys.tap || keys.dash || keys.pulse,false);
    if (g.phase==="paused") G.pause(g);
    player.hp=G.RULES.hp;
    advance(g,keys,30);
    assert.equal(g.events.some(e=>["shot","dash","pulse"].includes(e.type)),false);
  }
  const g=round({mode:"relay"}), keys=new Controls();
  g.relay.carrier=0;
  keys.press("Space");
  assert.equal(tick(g,keys).dash,false);
  assert.equal(keys.dash,false);
  g.relay.carrier=null;
  advance(g,keys,12);
  assert.equal(g.events.some(e=>e.type==="dash"),false);
});

test("a pass and a ready dash on the same tick keep their original action ordering", () => {
  const g=round({mode:"relay"}), keys=new Controls(), player=g.actors[0];
  place(player,0,0); g.relay.carrier=0; g.relay.state="carried";
  keys.press("KeyQ",[5,0,0]); keys.press("Space");
  const input=tick(g,keys);
  assert.equal(input.pass,true); assert.equal(input.dash,true);
  assert.equal(g.relay.carrier,null);
  assert.ok(player.dashLeft>0);
});

test("shooting and pulsing during a short remaining dodge wait without changing the vane timing", () => {
  const g=round(), keys=new Controls(), player=g.actors[0];
  place(player,0,0);
  player.dashLeft=0.045; player.dashX=0; player.dashZ=1;
  keys.trigger(); keys.held=false; keys.press("KeyE");
  assert.equal(tick(g,keys).fire,false);
  assert.ok(keys.tap && keys.pulse);
  advance(g,keys,8);
  assert.equal(player.shots,1);
  assert.equal(g.events.filter(e=>e.type==="pulse").length,1);

  const vane=round(), exact=new Controls(), runner=vane.actors[0];
  runner.vaneCd=0.06;
  exact.press("KeyF");
  assert.equal(tick(vane,exact).vane,true,"F remains an immediate edge");
  advance(vane,exact,10);
  assert.equal(vane.events.filter(e=>e.type==="vane").length,0);
  assert.equal(runner.vaneLeft,0,"an early parry must not auto-activate later");
});

test("a new dash does not falsely consume a queued shot or pulse as if it fired", () => {
  const g=round(), keys=new Controls(), player=g.actors[0];
  keys.trigger(); keys.held=false; keys.press("KeyE"); keys.press("Space");
  const input=tick(g,keys);
  assert.equal(input.dash,true);
  assert.equal(input.fire || input.pulse,false);
  assert.ok(keys.tap && keys.pulse);
  advance(g,keys,30);
  assert.equal(player.shots,0);
  assert.equal(g.events.some(e=>e.type==="pulse"),false,"a full dodge outlasts the short buffer");
  assert.equal(keys.tap || keys.pulse,false);
});

test("the real client retains a buffered quick click's original target after the pointer moves away", () => {
  const p=boot(), g=p.matches[0], [player,,,foe]=g.actors;
  place(player,-3,0); place(foe,1,0);
  p.key("Enter"); p.frame(2);
  player.fireCd=0.06;
  const head=p.views[0].locate(foe.x,1.7,foe.z);
  p.pointer("pointerdown",head.x,head.y,{buttons:1});
  p.pointer("pointerup",head.x,head.y,{buttons:0});
  p.pointer("pointermove",1,1,{button:-1,buttons:0});
  p.frame(3);
  assert.equal(player.shots,0,"the driver has not finished cooling down");
  p.frame(20);
  assert.equal(player.shots,1);
  assert.equal(foe.hp,G.RULES.hp-G.RULES.shotDamage,"the shot goes to the click, not the later pointer position");
  p.frame(40);
  assert.equal(player.shots,1);
});

test("physical buttons zero repairs a missed release without deleting an unconsumed quick click", () => {
  for (const waiting of [false,true]) {
    const p=boot(), g=p.matches[0], [player,,,foe]=g.actors, canvas=p.id("arena");
    place(player,-3,0); place(foe,1,0);
    p.key("Enter"); p.frame(2);
    if (waiting) player.fireCd=0.06;
    const head=p.views[0].locate(foe.x,1.7,foe.z);
    p.pointer("pointerdown",head.x,head.y,{buttons:1});
    if (!waiting) p.frame(2);
    // Some pointer/device transitions omit pointerup, but the next move reports the released buttons.
    p.pointer("pointermove",1,1,{button:-1,buttons:0});
    assert.equal(canvas.captured,null);
    canvas.emit("lostpointercapture",{pointerId:1});
    p.frame(75);
    assert.equal(player.shots,1,waiting ? "preserve the waiting tap" : "stop held fire immediately");
    assert.equal(foe.hp,G.RULES.hp-G.RULES.shotDamage);
  }
});

test("dash and pulse tiles use the same buffered actions as their keys and explain long cooldowns", () => {
  const p=boot(), g=p.matches[0], player=g.actors[0];
  p.frame();
  for (const id of ["dash-card","pulse-card"]) {
    assert.equal(p.id(id).tagName,"BUTTON");
    assert.ok(p.id(id).disabled);
    p.id(id).emit("click");
  }
  assert.equal(g.phase,"ready","ability controls cannot accidentally start a match");
  p.key("Enter"); p.frame(2);
  for (const [id,cooldown,type] of [["dash-card","dashCd","dash"],["pulse-card","pulseCd","pulse"]]) {
    player[cooldown]=0.06;
    assert.equal(p.id(id).disabled,false);
    p.id(id).emit("click");
    assert.equal(p.doc.activeElement,p.id("arena"));
    p.frame(14);
    assert.equal(g.events.filter(e=>e.type===type).length,1);
  }
  player.dashCd=1.5;
  p.id("dash-card").emit("click"); p.frame();
  assert.match(p.id("combat-feedback").textContent,/衝刺冷卻中/);
  p.frame(100);
  assert.equal(g.events.filter(e=>e.type==="dash").length,1,"an early click expires instead of triggering much later");
});

test("opening a menu or being knocked out clears client buffers before a resume or respawn", () => {
  for (const interruption of ["pause","ko"]) {
    const p=boot(), g=p.matches[0], [player,,,foe]=g.actors;
    p.key("Enter"); p.frame(2);
    player.fireCd=player.dashCd=player.pulseCd=0.08;
    const head=p.views[0].locate(foe.x,1.7,foe.z);
    p.pointer("pointerdown",head.x,head.y,{buttons:1});
    p.key("Space"); p.up("Space"); p.key("KeyE"); p.up("KeyE");
    p.frame();
    if (interruption==="pause") {
      p.key("Escape"); p.frame();
      assert.equal(g.phase,"paused");
      p.action("Return to yard"); p.frame(30);
    } else {
      p.api.game.hurt(g,foe,player,G.RULES.hp); p.frame();
      assert.equal(player.hp,0);
      assert.ok(p.id("dash-card").disabled && p.id("pulse-card").disabled);
      p.key("Space"); p.up("Space");
      p.frame(225);
      assert.equal(player.hp,G.RULES.hp);
    }
    assert.equal(player.shots,0,"held fire and buffered taps are discarded");
    assert.equal(g.events.some(e=>e.type==="dash" || e.type==="pulse"),false);
    p.pointer("pointerup",head.x,head.y,{buttons:0});
  }
});
