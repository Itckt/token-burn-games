"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {workshop,edit} = require("./workshop-harness");

function memory() {
  let raw=null;
  return {getItem:()=>raw,setItem:(key,value)=>{raw=value;},read:()=>JSON.parse(raw || "{}")};
}
function begin(w) {
  w.id("post-feature").click();
  assert.equal(w.id("post-hud").dataset.phase,"ready");
  assert.equal(w.id("in-play").textContent,"0","there is time to read the instructions");
  w.key("j");
  assert.equal(w.id("post-verb").textContent,"蓋印");
}
function reachWindow(w) {
  for (let i=0;i<120 && w.id("post-hud").dataset.phase!=="open";i++) w.tick(1,50);
  assert.equal(w.id("post-hud").dataset.phase,"open");
}

test("desktop and touch controls deliver a four-stop postcard, save the record and open the harder route", () => {
  const storage=memory(), w=workshop({localStorage:storage,reducedMotion:true});
  assert.match(w.id("post-map-credit").textContent,/\(c\) OpenStreetMap contributors/);
  assert.equal(w.key("j").defaultPrevented,false,"workshop keys keep their original scope");
  begin(w);
  assert.equal(w.id("view-name").textContent,"Follow marble");
  let accepted=0;
  for (let frame=0; frame<1100 && w.id("post-hud").dataset.phase!=="result"; frame++) {
    w.tick(1,1000/30);
    if (w.id("post-hud").dataset.phase!=="open" || parseInt(w.id("post-distance").textContent)>1) continue;
    const before=w.id("post-score").textContent;
    w.key("j",{repeat:true});
    assert.equal(w.id("post-score").textContent,before);
    if (accepted%2) w.id("post-action").click(); else w.key("J");
    assert.match(w.id("post-call").textContent,/正中 \+100/);
    accepted++;
  }
  assert.equal(accepted,4); assert.equal(w.id("post-score").textContent,"400 / 400");
  assert.match(w.id("post-title").textContent,/四站正中/);
  assert.equal(w.id("post-next").hidden,false);
  assert.deepEqual(storage.read().postBest,{apliu:400});
  assert.deepEqual(storage.read().medals,{});
  w.id("review-run").click(); w.tick(4);
  assert.equal(w.id("post-hud").hidden,true);
  assert.equal(w.key("j").defaultPrevented,false);
  w.id("replay-exit").click();
  assert.equal(w.id("post-hud").dataset.phase,"result");
  w.id("post-next").click();
  assert.match(w.id("track-name").textContent,/福華/);
  assert.equal(w.id("post-distance").textContent,"±8 m");
  assert.equal(w.id("post-score").textContent,"首航");
  w.id("district-heading-leave").click();
  assert.equal(w.id("post-hud").hidden,true);
  assert.equal(w.id("track-name").textContent,"Kowloon Switchback");
  const reopened=workshop({localStorage:storage});
  reopened.id("district-open").click();
  assert.equal(reopened.id("post-score").textContent,"最佳 400");
});

test("pause, help, an inactive tab and graphics loss hold the same postal window; restart releases a fresh bag", () => {
  const w=workshop();
  begin(w); reachWindow(w);
  const distance=w.id("post-distance").textContent;
  w.id("pause").click(); w.tick(12,100);
  assert.equal(w.id("post-action").disabled,true);
  w.key("j"); assert.equal(w.id("post-score").textContent,"0 / 400");
  w.id("pause").click();
  w.id("help-open").click(); w.tick(10,100); w.key("j");
  assert.equal(w.id("post-distance").textContent,distance);
  w.id("help-close").click();
  w.doc.hidden=true; w.doc.fire("visibilitychange"); w.tick(12,100);
  assert.equal(w.frames.size,0); w.key("j");
  w.doc.hidden=false; w.doc.fire("visibilitychange");
  w.gl.lost=true; w.id("scene").fire("webglcontextlost"); w.tick(10,100);
  assert.equal(w.id("post-action").disabled,true);
  w.gl.lost=false; w.id("scene").fire("webglcontextrestored"); w.tick();
  assert.equal(w.id("post-distance").textContent,distance);
  const shader=w.gl.programs.filter(p=>p.lit).at(-1);
  assert.equal(shader.uniforms.get("uPost")[0],1);
  assert.equal(shader.uniforms.get("uGateLight")[0],1);
  w.key("j",{},w.id("speed"));
  assert.equal(w.id("post-score").textContent,"0 / 400","a form field owns its keystrokes");
  w.id("post-action").click();
  assert.equal(w.id("post-score").textContent,"60 / 400");
  w.key("h",{},w.id("scene")); w.id("drop").click();
  assert.equal(w.id("in-play").textContent,"1");
  w.id("district-retry").click();
  assert.equal(w.id("post-score").textContent,"0 / 400");
  assert.equal(w.id("post-title").textContent,"桂林街口");
  w.id("clear").click(); w.tick();
  assert.equal(w.id("post-hud").dataset.phase,"ready");
  assert.equal(w.id("in-play").textContent,"0");
  assert.equal(shader.uniforms.get("uPost")[0],0);
});

test("an unstamped arrival and a stalled bag give distinct feedback; sightseeing does not award postal records", () => {
  const storage=memory(),w=workshop({localStorage:storage});
  begin(w);
  for (let i=0;i<330 && w.id("post-hud").dataset.phase!=="result";i++) w.tick(1,100);
  assert.match(w.id("post-title").textContent,/欠印/);
  assert.deepEqual(w.id("post-marks").children.map(el=>el.dataset.state),Array(4).fill("missed"));
  assert.equal(w.id("post-next").hidden,true);
  edit(w,"speed",0); w.id("post-action").click();
  for (let i=0;i<85 && w.id("post-hud").dataset.phase!=="result";i++) w.tick(1,100);
  assert.match(w.id("post-title").textContent,/未送到/);
  assert.match(w.id("post-hint").textContent,/10 模型單位/);
  assert.deepEqual(storage.read().postBest,{apliu:0});
  w.id("district-route-list").children[1].click(); w.id("district-launch").click();
  assert.equal(w.id("post-hud").hidden,true);
  for (let i=0;i<360 && w.id("finished").textContent!=="1";i++) w.tick(1,100);
  assert.match(w.id("district-run-state").textContent,/到站/);
  assert.deepEqual(storage.read().postBest,{apliu:0});
});
