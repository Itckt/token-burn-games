"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {boot}=require("./offline-page.js");
const M=require("../src/math.js");
const F=require("../src/courier.js");
const {near}=require("./round.js");

function open(p) {
  const view=p.views.at(-1),render=view.renderCourier;
  let state;
  view.renderCourier=function(run,...args) { state=run; return render.call(this,run,...args); };
  p.id("courier-open").emit("click");p.frame();
  return ()=>state;
}
function clickShift(p,name) {
  const button=p.id("dialog-content").querySelector(".post-shifts").querySelectorAll("button").find(b=>b.textContent.includes(name));
  assert.ok(button);button.emit("click");p.frame();
  assert.equal(button.getAttribute("aria-pressed"),"true");
}

test("the lobby ticket opens a mapped shift brief and returns to the original arena and loadout",()=>{
  const p=boot(),view=p.views[0];
  p.id("pick-signal").emit("click");p.id("scene-golden").emit("click");
  const match=p.matches.at(-1),deck=match.deck,light=view.light;
  const before=view.gl.staticUploads;
  assert.equal(view.district,undefined,"the district is lazy");
  assert.match(p.id("map-credit").textContent,/\(c\) OpenStreetMap contributors/);
  assert.ok(p.id("post-ticket-map").ink.calls>100);
  const state=open(p);
  assert.equal(match.phase,"paused");assert.equal(p.id("game").inert,true);
  assert.ok(p.id("dialog-content").querySelector(".post-chart").ink.calls>100);
  assert.match(p.id("dialog-content").textContent,/840 m/);
  assert.equal(view.gl.staticUploads-before,5);
  clickShift(p,"Express");
  assert.equal(state().limit,F.shifts.express.limit);
  p.key("Escape");p.frame();
  assert.equal(match,p.matches.at(-1));assert.equal(match.phase,"ready");assert.equal(match.deck,deck);
  assert.equal(view.light,light);assert.equal(p.doc.activeElement,p.id("courier-open"));
  p.id("deploy").emit("click");p.frame(2);
  assert.equal(match.phase,"playing");assert.equal(p.id("post-count").textContent,"0 / 3");
});

test("flight accepts buffered lane and post inputs, toggle buttons and held keys without starting the crew match",()=>{
  const p=boot(),state=open(p),g=p.matches[0];
  p.action("起飛 · Launch");p.frame();
  p.key("Space");p.up("Space");p.frame(2);
  assert.equal(state().notice.kind,"early");assert.match(p.id("post-callout").textContent,/Too early/);
  p.id("post-left").emit("click");p.id("post-boost").emit("click");p.frame(5);
  assert.equal(state().side,-1);assert.equal(state().boosting,true);
  assert.equal(p.id("post-left").getAttribute("aria-pressed"),"true");
  p.id("post-brake").emit("click");p.key("KeyD");p.up("KeyD");p.frame(6);
  assert.equal(state().side,1);assert.equal(state().boosting,false);
  assert.equal(p.id("post-brake").getAttribute("aria-pressed"),"true");
  p.key("KeyG");p.key("KeyC");p.pointer("pointerdown",200,300);p.frame();
  assert.equal(p.id("overlay").hidden,true);assert.equal(g.elapsed,0);assert.equal(g.actors[0].shots,0);
  const r=state(), stop=F.stops[0];
  Object.assign(r,{distance:stop.at-.8,side:stop.side,offset:stop.side*F.lane,charge:1});
  p.frame();
  assert.match(p.id("post-drop").className,/post-ready/);
  p.id("post-drop").emit("click");p.frame();
  assert.equal(r.slips[0].grade,"clean");assert.equal(p.id("post-count").textContent,"1 / 3");
  assert.match(p.id("post-name").textContent,/城西道/);
  assert.match(p.id("post-callout").textContent,/Clean delivery.*Boost \+2 s/);
  assert.match(p.id("post-stamps").children[0].className,/stamped/);
});

test("a failed district shadow leaves the arena playable and pressing the ticket again reuses its geometry",()=>{
  const p=boot(),view=p.views[0],gl=view.gl,arenaMap=view.map;
  gl.options.failCompile=true;
  p.id("courier-open").emit("click");p.frame();
  assert.equal(p.matches[0].phase,"ready");assert.equal(p.id("overlay").hidden,true);
  assert.match(p.id("combat-feedback").textContent,/postal ticket again/);
  assert.equal(view.map,arenaMap);assert.equal(view.district.map,null);
  assert.equal(gl.textures.filter(t=>!t.deleted).length,1);
  const uploads=gl.staticUploads;gl.options.failCompile=false;
  p.id("courier-open").emit("click");p.frame();
  assert.match(p.id("dialog-title").textContent,/Harbour Post/);
  assert.equal(gl.staticUploads,uploads);
  p.key("Escape");p.frame();assert.equal(p.id("combat-feedback").hidden,true);
});

test("help, tab suspension and graphics recovery preserve a flight and release held throttle and pending mail",()=>{
  const p=boot(),state=open(p);
  p.action("起飛 · Launch");p.frame();
  p.id("post-boost").emit("click");p.key("KeyW");p.frame(5);
  p.key("Space");p.key("Slash");
  assert.match(p.id("dialog-title").textContent,/Paused/);
  const r=state(),stamp=JSON.stringify(r);
  p.frame(20,200);assert.equal(JSON.stringify(r),stamp);
  p.key("Escape");p.frame(4);
  assert.equal(r.notice,null);assert.equal(r.boosting,false);
  p.doc.hidden=true;p.doc.emit("visibilitychange");
  const t=r.elapsed;p.frame(20,200);assert.equal(r.elapsed,t);assert.equal(p.pending(),0);
  p.doc.hidden=false;p.doc.emit("visibilitychange");p.frame();p.action("繼續飛行");p.frame(3);
  p.id("arena").emit("webglcontextlost");const frozen=JSON.stringify(r);p.frame(10,1000);
  assert.equal(JSON.stringify(r),frozen);assert.match(p.id("dialog-title").textContent,/Graphics interrupted/);
  p.id("arena").emit("webglcontextrestored");p.frame(4);
  assert.equal(p.views.length,2);assert.equal(JSON.stringify(r),frozen);assert.match(p.id("dialog-title").textContent,/Paused/);
  p.action("繼續飛行");p.frame(4);
  assert.ok(r.elapsed>t);assert.equal(p.matches[0].elapsed,0);
  p.key("Escape");p.action("返回貨場");p.frame();
  assert.equal(p.id("deployment").hidden,false);assert.equal(p.matches[0].phase,"ready");
});

test("a full express flight through the HTML controls earns a gold stamp and separate session best",()=>{
  const p=boot(),state=open(p);
  clickShift(p,"Express");p.action("起飛 · Launch");p.frame();p.key("KeyW");
  const drive=state();
  for (let i=0;i<700 && drive.phase==="flying";i++) {
    const stop=F.stops[drive.slips.length],ring=F.rings[drive.ringIndex],target=ring?.at<stop.at ? ring : stop;
    p.key(target.side<0 ? "KeyA" : "KeyD");
    if (Math.abs(stop.at-drive.distance)<=1.6) {p.key("Space");p.up("Space");}
    p.frame(1,85);
  }
  assert.equal(drive.phase,"delivered");assert.equal(drive.caught,F.rings.length);
  assert.equal(p.id("dialog-title").textContent,"郵件全數送達");
  const result=p.id("dialog-content").textContent;
  assert.match(result,/Gold/);assert.match(result,/New best/);assert.equal(p.id("post-count").textContent,"3 / 3");
  p.id("arena").emit("webglcontextlost");p.id("arena").emit("webglcontextrestored");p.frame();
  assert.equal(p.id("dialog-content").textContent,result);
  p.action("揀郵班");assert.match(p.id("dialog-content").textContent,/最快/);
  clickShift(p,"Regular");assert.doesNotMatch(p.id("dialog-content").textContent,/最快/);
  p.action("起飛 · Launch");p.frame();
  assert.equal(p.id("post-count").textContent,"0 / 3");assert.equal(p.id("post-clock").textContent,"01:28");
});

test("a timed-out run can retry immediately with a fresh mailbag and charge",()=>{
  const p=boot(),state=open(p);
  p.action("起飛 · Launch");p.frame(2);
  state().elapsed=state().limit-.02;p.frame(4);
  assert.equal(state().phase,"expired");assert.equal(p.id("dialog-title").textContent,"郵班時間到");
  assert.doesNotMatch(p.id("dialog-content").textContent,/New best/);
  p.action("再飛一轉 · Retry");p.frame(2);
  assert.equal(state().phase,"flying");assert.equal(state().slips.length,0);assert.equal(state().charge,F.capacity);
  assert.equal(p.doc.activeElement,p.id("arena"));
});

test("one cached district can render the full route at bounded draw counts with either shadow capability",()=>{
  for (const fallback of [false,true]) {
    const p=boot({noShadowBuffer:fallback,dpr:3}),view=p.views[0],gl=view.gl,state=open(p);
    assert.equal(view.district.map.size,fallback ? 1 : 2048);
    const original=view.beginSurface;
    let matrix;
    view.beginSurface=function(vp,...args) {matrix=vp;return original.call(this,vp,...args);};
    p.action("起飛 · Launch");p.frame();
    const uploads=gl.staticUploads, maps=gl.textures.length;
    for (const [w,h] of [[1360,670],[420,650]]) {
      p.doc.options.width=w;p.doc.options.height=h;
      for (let distance=0;distance<F.finish;distance+=25) {
        const r=state();r.distance=distance;
        const stop=F.stops.findIndex(s=>s.at>=distance);
        r.slips=F.stops.slice(0,stop).map(()=>({time:-10,grade:"clean"}));
        r.ringIndex=F.rings.filter(s=>s.at<distance).length;
        const draws=gl.draws,batches=gl.dynamicUploads;
        view.renderCourier(r,0);
        assert.ok(gl.draws-draws<=9 && gl.draws-draws>=3);
        assert.equal(gl.dynamicUploads-batches,1);
        const projected=side=>{const q=F.position(distance,side*F.lane);return M.project(matrix,q.x/2,F.altitude/2,q.z/2);};
        const left=projected(-1),right=projected(1);
        for (const point of [left,right]) assert.ok(point.every(v=>Math.abs(v)<.99),"both lanes fit inside the clip volume");
        assert.ok(left[0]<right[0],"right input always moves to screen right");
        assert.ok(gl.depthWrite && !gl.enabled.has(gl.BLEND) && gl.enabled.has(gl.CULL_FACE));
      }
    }
    assert.equal(gl.staticUploads,uploads);assert.equal(gl.textures.length,maps);
    p.id("motion").emit("click");const clock=view.clock;
    view.renderCourier(state(),.1);
    assert.equal(view.clock,clock);
    const old=view.district.map;
    p.key("Escape");p.action("返回貨場");p.id("scene-golden").emit("click");
    assert.equal(old.tex.deleted,true);
    p.id("courier-open").emit("click");p.frame();
    assert.equal(gl.staticUploads,uploads);assert.notEqual(view.district.map,old);
  }
});

test("the arena's runner shadows and harbour glints respond to the selected Hong Kong Sun",()=>{
  const p=boot(),view=p.views[0],blobs=[],halves=[];
  const blob=view.batch.blob,uniform=view.gl.uniform3fv;
  view.batch.blob=function(...args) {blobs.push(args);return blob.apply(this,args);};
  view.gl.uniform3fv=function(loc,value) {if (loc.name==="uHalfLight") halves.push(Array.from(value));return uniform.call(this,loc,value);};
  const player=p.matches[0].actors[0];
  function shadow() {
    blobs.length=0;p.frame();
    const [x,z,radius,,height,axisX,axisZ]=blobs.find(args=>args.length===7);
    const sun=view.environment.sunDirection;
    assert.ok((x-player.x)*sun[0]+(z-player.z)*sun[2]<0);
    near(axisX*sun[2]-axisZ*sun[0],0,1e-6);assert.ok(height>.09);
    return radius;
  }
  const noon=shadow();p.id("scene-golden").emit("click");
  assert.ok(shadow()>noon);
  assert.notDeepEqual(halves[0],halves.at(-1));
  for (const h of halves) near(Math.hypot(...h),1,1e-6);
});

test("rival selection survives warm-up, mode changes and rematches, and close games show the stakes",()=>{
  const p=boot(),select=p.id("rival-skill");
  select.value="friendly";select.emit("change");
  assert.equal(p.matches[0].difficulty,"friendly");
  p.id("practice-start").emit("click");p.id("coach-exit").emit("click");p.id("pick-freight").emit("click");
  const g=p.matches.at(-1);assert.equal(g.difficulty,"friendly");
  p.key("Enter");p.frame();
  g.scores[1]=1;p.frame();assert.match(p.id("round-pressure").textContent,/Rival match point/);
  g.scores[0]=1;p.frame();assert.match(p.id("round-pressure").textContent,/Next point wins/);
  g.scores=[0,0];g.remaining=10;p.frame();
  assert.match(p.id("round-pressure").textContent,/Break the tie/);assert.match(p.id("clock").className,/last-seconds/);
  select.value="expert";select.emit("change");assert.equal(g.difficulty,"friendly");
  p.key("Escape");p.action("Restart round");p.frame();
  assert.equal(p.matches.at(-1).difficulty,"friendly");assert.equal(p.id("round-pressure").hidden,true);
});
