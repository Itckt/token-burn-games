"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { SITES, LANDMARKS, EARTH_RADIUS_M, localMetres } = require("../js/hk-geography.js");
const { harbourMesh } = require("../js/geometry.js");
const { harbourView, harbourAimAt } = require("../js/camera.js");
const { project, radians } = require("../js/math.js");
const { observerAt, observe, localDate } = require("../js/sky.js");
const { HarbourRoll, HARBOUR_SHOTS } = require("../js/fieldwork.js");
const { HarbourRenderer } = require("../js/renderer.js");
const { mountHarbourCamera } = require("../js/expedition.js");
const { mount } = require("../js/app.js");
const { application, environment, MemoryStorage, declarations } = require("./fixtures.js");
const rawSun = require("../data/hko/sun-2026-original.json");

function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + " differs from " + expected);
}
function minuteOfDay(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}
const value = (p, id) => p.get("harbour-" + id).textContent;
const node = (p, id) => p.get("harbour-" + id);
function input(p, id, v, event = "input") {
  node(p,id).value = String(v); node(p,id).emit(event);
}
function pointer(x, y, id = 1) {
  return { button: 0, pointerId: id, clientX: x, clientY: y };
}
function filmButton(p, index) { return node(p,"film").children[index].children[0]; }

test("local east, north and up in metres agree with an independent Cartesian Earth rotation", () => {
  const site = SITES.harbour;
  function cartesian(point, elevation) {
    const a = radians(point.latitude), b = radians(point.longitude), r = EARTH_RADIUS_M + elevation;
    return [r*Math.cos(a)*Math.cos(b), r*Math.cos(a)*Math.sin(b), r*Math.sin(a)];
  }
  const base = cartesian(site,site.elevationM), lat = radians(site.latitude), lon = radians(site.longitude);
  for (const tower of LANDMARKS) {
    const d = cartesian(tower,tower.heightM).map((v,i) => v-base[i]);
    const p = localMetres(site,tower,tower.heightM);
    near(p.east, -Math.sin(lon)*d[0] + Math.cos(lon)*d[1]);
    near(p.north, -Math.sin(lat)*(Math.cos(lon)*d[0]+Math.sin(lon)*d[1]) + Math.cos(lat)*d[2]);
    near(p.up, Math.cos(lat)*(Math.cos(lon)*d[0]+Math.sin(lon)*d[1]) + Math.sin(lat)*d[2]);
  }
  assert.deepEqual(localMetres(site,site,site.elevationM), { east:0, north:0, up:0 });
  assert.throws(() => localMetres(site,site,NaN),RangeError);
  assert.throws(() => localMetres({...site,eyeHeightM:-1},site,0),RangeError);
});

test("the batched skyline mesh places each roof at its published height and representative position", () => {
  const data = harbourMesh();
  assert.deepEqual(data,harbourMesh());
  assert.equal(data.length % 21,0);
  assert.ok(data.every(Number.isFinite));
  assert.ok(data.length / 21 < 3500);
  for (const shot of HARBOUR_SHOTS) {
    const [x,y,z] = shot.roof, roof = [];
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < data.length; i += 7) {
      if (Math.hypot(data[i]-x,data[i+2]-z) > 80) continue;
      minY = Math.min(minY,data[i+1]); maxY = Math.max(maxY,data[i+1]);
      if (Math.abs(data[i+1]-y) < .001) roof.push([data[i],data[i+2]]);
    }
    assert.ok(roof.length >= 3, shot.id);
    near(maxY, y, .001);
    near(maxY-minY, shot.landmark.heightM, .001);
    for (const [axis,expected] of [[0,x],[1,z]]) {
      const xs = roof.map(p => p[axis]);
      assert.ok(Math.min(...xs) <= expected && Math.max(...xs) >= expected, "roof encloses its cited point");
    }
  }
});

test("each rooftop is in the establishing view and tapping its projection centres the same real roof", () => {
  for (const [width,height] of [[320,240],[900,420],[1620,360]]) {
    const view = harbourView(201,5,96,width/height);
    const xs = [];
    for (const shot of HARBOUR_SHOTS) {
      const p = project(shot.roof,view.matrix,width,height);
      assert.ok(p && p.x > 0 && p.x < width && p.y > 0 && p.y < height);
      xs.push(p.x);
      const aim = harbourAimAt(view,p.x*2/width-1,1-p.y*2/height);
      near(aim.bearing,shot.bearingDeg,.00001);
      near(aim.elevation,shot.elevationDeg,.00001);
      const aligned = project(shot.roof,harbourView(aim.bearing,aim.elevation,shot.fov,width/height).matrix,width,height);
      near(aligned.x,width/2,.001); near(aligned.y,height/2,.001);
    }
    assert.ok(xs[0] > xs[1] && xs[1] > xs[2], "west appears to the right when looking across the harbour");
  }
});

test("all 365 rolls use the original HKO sunset for that HKT date and admit three perfect exposures", () => {
  assert.throws(() => new HarbourRoll("2026-02-29"),RangeError);
  for (const [date,,,set] of rawSun.data) {
    const roll = new HarbourRoll(date);
    assert.equal(roll.sunset,minuteOfDay(set));
    for (const [i, offset] of [-15,0,20].entries()) {
      assert.ok(roll.begin());
      assert.equal(roll.targetMinute,minuteOfDay(set)+offset);
      assert.equal(localDate(roll.midnight + roll.targetMinute/1440, SITES.harbour).toISOString().slice(0,10),date);
      roll.setMinute(roll.targetMinute);
      roll.aim(roll.shot.bearingDeg,roll.shot.elevationDeg);
      assert.equal(roll.expose().score,100);
      assert.equal(roll.photos.length,i+1);
      assert.equal(roll.expose(),null);
    }
    assert.equal(roll.phase,"complete"); assert.equal(roll.score,300); assert.equal(roll.begin(),false);
  }
});

test("the shutter independently checks angular and time errors at the inclusive, narrowing limits", () => {
  const roll = new HarbourRoll();
  assert.equal(roll.expose(),null);
  for (const shot of HARBOUR_SHOTS) {
    roll.begin(); assert.equal(roll.begin(),false);
    roll.aim(shot.bearingDeg,shot.elevationDeg);
    roll.setMinute(roll.targetMinute-shot.timeTolerance-1);
    let result = roll.expose();
    assert.ok(result.framed && !result.timed); assert.equal(result.score,0);
    roll.setMinute(roll.targetMinute+shot.timeTolerance);
    roll.aim(shot.bearingDeg,shot.elevationDeg+shot.aimTolerance+.001);
    result = roll.expose();
    assert.ok(result.timed && !result.framed); assert.equal(result.score,0);
    roll.aim(shot.bearingDeg,shot.elevationDeg+shot.aimTolerance);
    assert.equal(roll.expose().score,50);
  }
  assert.equal(roll.score,150);
});

test("the shoot clock loops inside a single assignment, scrubbing freezes it, and aim stays inside the harbour", () => {
  const roll = new HarbourRoll(); roll.begin();
  const start = roll.cursor;
  roll.advance(17*100+2.5); near(roll.cursor,start+2.5);
  for (const value of [NaN,Infinity,-1,0]) roll.advance(value);
  near(roll.cursor,start+2.5);
  roll.setMinute(10000); assert.equal(roll.minute,roll.lastMinute);
  roll.advance(54); assert.equal(roll.minute,roll.lastMinute);
  roll.setMinute(-100); assert.equal(roll.minute,roll.firstMinute);
  roll.setMinute(NaN); assert.equal(roll.minute,roll.firstMinute);
  roll.aim(-1,-100); assert.equal(roll.bearing,120); assert.equal(roll.elevation,-9);
  roll.aim(Infinity,NaN); assert.equal(roll.bearing,120); assert.equal(roll.elevation,-9);
  roll.aim(400,100); assert.equal(roll.bearing,276); assert.equal(roll.elevation,32);
});

test("the harbour uses three draws, bounded framebuffer size and no frame-by-frame GPU uploads", () => {
  const canvas = node(environment(),"view"), renderer = new HarbourRenderer(canvas), gl = canvas.gl;
  const view = harbourView(201,5,96,2), light = [.4,.1,.91];
  const resources = [gl.programs.length,gl.buffers.length,gl.uploads];
  for (const phase of [-15,0,20]) {
    gl.draws.length = 0;
    renderer.draw(view,light,phase,1800,900,3);
    assert.ok(canvas.width*canvas.height <= 1000000);
    const [sky,reflection,city] = gl.draws;
    assert.equal(gl.draws.length,3); assert.equal(sky.count,4);
    assert.ok(reflection.blend && !reflection.depth && city.depth && !city.blend);
    assert.equal(reflection.vertex,city.vertex); assert.equal(reflection.count,city.count);
    assert.deepEqual(city.prog.values.get("uSun"),light);
    assert.equal(sky.prog.values.get("uEyeHeight")[0],SITES.harbour.elevationM);
    assert.equal(city.prog.values.get("uWaterY")[0],-SITES.harbour.elevationM);
    assert.deepEqual([gl.programs.length,gl.buffers.length,gl.uploads],resources);
  }
  for (const program of gl.programs) {
    const [vertex,fragment] = program.shaders.map(s => s.source);
    assert.deepEqual(declarations(vertex,"varying"),declarations(fragment,"varying"));
    for (const source of [vertex,fragment]) {
      const stack = [], pairs = {")":"(","]":"[","}":"{"};
      for (const c of source) {
        if ("([{".includes(c)) stack.push(c);
        if (")]}".includes(c)) assert.equal(stack.pop(),pairs[c]);
      }
      assert.equal(stack.length,0);
    }
  }
});

// Exercise the actual canvas transform and pointer handlers. The last roof
// starts outside the tighter lens, so pan it into view before tapping it.
function tapRoof(p, shot) {
  const canvas = node(p,"view");
  const projectRoof = () => project(shot.roof,canvas.gl.draws.at(-1).vp,canvas.clientWidth,canvas.clientHeight);
  let position = projectRoof();
  for (let i = 0; position.x < 4 && i < 90; i++) {
    node(p,"left").click(); position = projectRoof();
  }
  assert.ok(position.x >= 0 && position.x <= canvas.clientWidth && position.y >= 0 && position.y <= canvas.clientHeight);
  const tap = pointer(position.x,position.y);
  canvas.emit("pointerdown",tap); canvas.emit("pointerup",tap);
}

test("classic file entry plays a summer roll, prints each photo, reviews the correct light and keeps its best", () => {
  const storage = new MemoryStorage(), p = application({classic:true,storage});
  const date = "2026-06-21", sunset = minuteOfDay(rawSun.data.find(row => row[0] === date)[3]);
  const canvas = node(p,"view"), action = node(p,"action");
  input(p,"date",date,"change"); assert.equal(value(p,"sunset"),"19:10 HKT");
  assert.equal(node(p,"film").children.length,3); assert.equal(p.frames.size,1);
  let firstLight;
  for (const [i,shot] of HARBOUR_SHOTS.entries()) {
    action.click(); assert.equal(p.doc.activeElement,canvas);
    assert.equal(node(p,"date").disabled,true);
    if (i === 0) {
      p.key(" ",{target:canvas});
      assert.match(value(p,"feedback"),/未入相冊/); assert.equal(value(p,"count"),"0 / 3");
      assert.equal(p.get("status-text").textContent,"Running");
    }
    input(p,"time",sunset+shot.offset);
    assert.equal(p.frames.size,1,"scrubbing leaves only the atlas frame");
    tapRoof(p,shot);
    assert.ok(node(p,"reticle").classList.contains("locked"));
    assert.equal(value(p,"guide").includes("光線 ✓"),true);
    p.key(" ",{target:canvas,repeat:true}); assert.equal(node(p,"date").disabled,true);
    p.key(" ",{target:canvas});
    assert.equal(value(p,"count"),(i+1)+" / 3");
    assert.match(value(p,"feedback"),/100 \/ 100/);
    assert.equal(p.doc.activeElement,action);
    const img = filmButton(p,i).children[0].children[0];
    assert.equal(img.hidden,false); assert.match(img.src,/^data:image\/png/);
    if (i === 0) firstLight = [...canvas.gl.draws.at(-1).prog.values.get("uSun")];
  }
  assert.equal(value(p,"action-text"),"再影一卷"); assert.equal(node(p,"date").disabled,false);
  assert.equal(storage.getItem("orbit-atlas.afterglow.v1."+date),"300");
  const lastLight = [...canvas.gl.draws.at(-1).prog.values.get("uSun")];
  assert.ok(firstLight[1] > lastLight[1]);
  filmButton(p,0).click(); assert.equal(value(p,"clock"),"18:55 HKT");
  assert.deepEqual([...canvas.gl.draws.at(-1).prog.values.get("uSun")],firstLight);
  const sight = observe("sun",observerAt(new HarbourRoll(date).midnight+(sunset-15)/1440,SITES.harbour));
  near(firstLight[1],Math.sin(sight.altitude));
  assert.equal(p.get("sim-date").getAttribute("datetime"),"2026-01-01");
  action.click(); assert.equal(value(p,"count"),"0 / 3"); assert.match(value(p,"best"),/300/);
  assert.ok(filmButton(p,0).children[0].children[0].hidden);
  const reopened = environment({storage}); mountHarbourCamera(reopened.doc,reopened.win);
  input(reopened,"date",date,"change"); assert.match(value(reopened,"best"),/300/);
});

test("drag, fine adjustment, cancellation, clock suspension and context restoration keep the same exposure", () => {
  const p = environment();
  let visibility;
  p.win.IntersectionObserver = class { constructor(fn) { visibility = fn; } observe() {} };
  mountHarbourCamera(p.doc,p.win);
  node(p,"action").click();
  const canvas = node(p,"view"), before = value(p,"angles"), start = value(p,"clock");
  const down = pointer(360,200);
  canvas.emit("pointerdown",down); canvas.emit("pointercancel",down);
  canvas.emit("pointerup",pointer(480,200));
  assert.equal(value(p,"angles"),before);
  canvas.emit("pointerdown",down); canvas.emit("pointermove",pointer(300,225));
  canvas.emit("pointerup",pointer(300,225));
  assert.ok(parseFloat(value(p,"angles")) > parseFloat(before));
  const dragged = value(p,"angles");
  p.key("ArrowRight",{target:canvas,shiftKey:true});
  near(parseFloat(value(p,"angles"))-parseFloat(dragged),.25,.06);
  p.frame(0); p.frame(2000); assert.notEqual(value(p,"clock"),start);
  const held = value(p,"clock"); visibility([{isIntersecting:false}]);
  assert.equal(p.frames.size,0);
  visibility([{isIntersecting:true}]); node(p,"hold").click(); p.frame(90000);
  assert.equal(value(p,"clock"),held);
  const pose = value(p,"angles"), lost = canvas.emit("webglcontextlost");
  assert.ok(lost.defaultPrevented); assert.equal(p.frames.size,0);
  assert.equal(node(p,"finder").classList.contains("is-chart"),true);
  assert.match(value(p,"mode"),/方位輔助圖/);
  canvas.emit("webglcontextrestored"); assert.equal(value(p,"angles"),pose);
  assert.equal(value(p,"clock"),held); assert.equal(value(p,"count"),"0 / 3");
  assert.equal(node(p,"finder").classList.contains("is-chart"),false);
  node(p,"hold").click(); p.win.emit("blur"); assert.equal(p.frames.size,0);
});

test("the angular fallback and on-screen nudges finish the roll with storage denied or full", () => {
  for (const options of [{denyStorage:true},{storage:{getItem:() => "9999",setItem(){throw Error("quota");}}}]) {
    const p = environment({...options, offline:true}); mountHarbourCamera(p.doc,p.win);
    assert.equal(p.frames.size,0); assert.match(value(p,"mode"),/方位輔助圖/);
    assert.equal(node(p,"pins").children.filter(pin => !pin.hidden).length,3);
    input(p,"date","2027-01-01","change"); assert.equal(node(p,"date").value,"2026-01-01");
    assert.doesNotMatch(value(p,"best"),/9999/);
    for (const shot of HARBOUR_SHOTS) {
      node(p,"action").click(); input(p,"time",17*60+51+shot.offset);
      const [a,e] = value(p,"angles").split("/").map(parseFloat);
      const dx = Math.round(shot.bearingDeg-a), dy = Math.round(shot.elevationDeg-e);
      for (let i = 0; i < Math.abs(dx); i++) node(p,dx < 0 ? "left" : "right").click();
      for (let i = 0; i < Math.abs(dy); i++) node(p,dy < 0 ? "down" : "up").click();
      node(p,"action").click();
      assert.match(value(p,"feedback"),/已沖印/);
    }
    assert.equal(value(p,"count"),"3 / 3"); assert.match(value(p,"best"),/本頁/);
    const best = value(p,"best");
    input(p,"date","2026-12-31","change"); input(p,"date","2026-01-01","change");
    assert.equal(value(p,"best"),best);
  }
});

test("the camera honours reduced motion and resumes a requested clock when its finder scrolls into view", () => {
  const p = environment();
  let visibility;
  p.win.IntersectionObserver = class { constructor(fn) { visibility = fn; } observe() {} };
  p.win.matchMedia = query => ({matches:query === "(prefers-reduced-motion: reduce)"});
  mountHarbourCamera(p.doc,p.win);
  node(p,"action").click(); assert.equal(p.frames.size,0); assert.equal(value(p,"hold"),"走時");
  visibility([{isIntersecting:false}]);
  node(p,"hold").click(); assert.equal(p.frames.size,0);
  visibility([{isIntersecting:true}]); assert.equal(p.frames.size,1);
  p.frame(0); p.frame(2000); assert.equal(value(p,"clock"),"17:30 HKT");
  p.doc.hidden = true; p.doc.emit("visibilitychange");
  assert.equal(p.frames.size,0); assert.equal(value(p,"hold"),"走時");
});

test("browsing the atlas restores the map controls and offscreen orbital draws leave its clock running", () => {
  const p = environment(), visibility = new Map();
  p.win.IntersectionObserver = class {
    constructor(handler) { this.handler = handler; }
    observe(element) { visibility.set(element.id,this.handler); }
  };
  mount(p.doc,p.win);
  const space = p.get("space");
  p.frame(0); space.gl.draws.length = 0;
  visibility.get("stage")([{isIntersecting:false}]);
  p.frame(1000); assert.equal(space.gl.draws.length,0);
  assert.equal(p.get("sim-date").getAttribute("datetime"),"2026-01-02");
  p.get("atlas-browse").click(); assert.equal(p.doc.activeElement,space);
  visibility.get("stage")([{isIntersecting:true}]);
  p.frame(1100); assert.ok(space.gl.draws.length > 0);
  p.get("field-open").click();
  assert.equal(p.get("observatory-dialog").open,true);
});
