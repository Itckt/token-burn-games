"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { SITES, EARTH_RADIUS_M, FERRY_TRACK, FERRY_LENGTH_M, ferryPosition,
  ferryCrossing, localMetres } = require("../js/hk-geography.js");
const { HARBOUR_SHOTS, FERRY_SHOTS, FERRY_SPEED_MPS, FERRY_DECK_Y, FerryRoll } = require("../js/fieldwork.js");
const { harbourView } = require("../js/camera.js");
const { project, radians } = require("../js/math.js");
const { harbourMesh } = require("../js/geometry.js");
const { mountHarbourCamera } = require("../js/expedition.js");
const { application, environment, MemoryStorage, html } = require("./fixtures.js");
const sun = require("../data/hko/sun-2026-original.json");
const normals = require("../data/hko/normals-1991-2020.json").rows;

function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual-expected) <= tolerance, `${actual} differs from ${expected}`);
}
function minutes(hhmm) {
  const [h,m] = hhmm.split(":").map(Number);
  return h*60+m;
}
const get = (p, id) => p.get("harbour-" + id);
function changeDate(p, date) {
  const input = get(p,"date");
  input.value = date; input.emit("change");
}

test("the offline crossing has a measured length, forward course and three foreground sightline intersections", () => {
  const piers = [{latitude:22.2935,longitude:114.1680}, {latitude:22.2838,longitude:114.1751}];
  for (const [i, s] of [-1,FERRY_LENGTH_M+1].entries()) {
    const p = ferryPosition(s);
    const north = radians(piers[i].latitude - SITES.harbour.latitude) * EARTH_RADIUS_M;
    const east = radians(piers[i].longitude - SITES.harbour.longitude) * EARTH_RADIUS_M * Math.cos(radians(SITES.harbour.latitude));
    near(p.north,north,.1); near(p.east,east,.1);
  }
  const total = FERRY_TRACK.slice(1).reduce((sum,b,i) => {
    const a = FERRY_TRACK[i], length = Math.hypot(b.east-a.east,b.north-a.north);
    const mid = ferryPosition(a.metres + length/2);
    near(mid.east,(a.east+b.east)/2); near(mid.north,(a.north+b.north)/2);
    near(mid.courseEast,(b.east-a.east)/length); near(mid.courseNorth,(b.north-a.north)/length);
    const back = ferryPosition(a.metres + length/2,true);
    near(back.courseEast,-mid.courseEast); near(back.courseNorth,-mid.courseNorth);
    return sum+length;
  },0);
  near(total,FERRY_LENGTH_M); assert.ok(total > 1350 && total < 1450);
  assert.ok(FERRY_TRACK.length <= 80);
  assert.throws(() => ferryPosition(NaN),RangeError);
  let lastExit = 0;
  for (const [i,shot] of FERRY_SHOTS.entries()) {
    const p = ferryPosition(shot.crossingM), roof = HARBOUR_SHOTS[i].roof;
    assert.ok(shot.entryM > lastExit && shot.crossingM > shot.entryM && shot.exitM > shot.crossingM);
    lastExit = shot.exitM;
    near((Math.atan2(p.east,p.north) * 180/Math.PI + 360) % 360, shot.bearingDeg);
    const towerRange = Math.hypot(roof[0], roof[2]);
    assert.ok(Math.hypot(p.east,p.north) < towerRange);
    // Use the vector to the actual rooftop, independently of the bearing helper.
    for (const [distance,offset] of [[shot.entryM,shot.gateM],[shot.crossingM,0],[shot.exitM,-shot.gateM]]) {
      const boat = ferryPosition(distance);
      near((-roof[2]*boat.east - roof[0]*boat.north)/towerRange, offset);
    }
  }
  assert.equal(ferryCrossing(180,10000),null);
});

test("every accepted composition has room for the real roof and ferry on narrow and panoramic screens", () => {
  for (const shot of FERRY_SHOTS) {
    for (const [w,h] of [[280,250],[820,420],[1740,320]]) {
      for (const aim of [-shot.aimTolerance,0,shot.aimTolerance]) {
        const view = harbourView(shot.bearingDeg,shot.elevationDeg+aim,shot.fov,w/h);
        for (const s of [shot.entryM,shot.crossingM,shot.exitM]) {
          const p = ferryPosition(s);
          for (const v of [shot.roof,[p.east,FERRY_DECK_Y-4.5,-p.north],[p.east,FERRY_DECK_Y+6,-p.north]]) {
            const px = project(v,view.matrix,w,h);
            assert.ok(px && px.x > 0 && px.x < w && px.y > 0 && px.y < h,shot.id);
          }
        }
      }
    }
  }
});

test("the 365 scenic runs use the source HKT sunset and climate month, with three attainable perfect captures each", () => {
  for (const [date,,,sunset] of sun.data) {
    const roll = new FerryRoll(date);
    assert.equal(roll.departure,minutes(sunset)+8);
    assert.deepEqual(roll.climate,normals[Number(date.slice(5,7))-1]);
    let previousEnd = -Infinity;
    for (const shot of FERRY_SHOTS) {
      assert.equal(roll.begin(),true);
      assert.equal(roll.shot,shot);
      assert.ok(roll.cursor >= previousEnd);
      roll.aim(shot.bearingDeg,shot.elevationDeg);
      roll.advance((roll.targetMinute-roll.cursor)*60/shot.pace);
      near(roll.ferryAt(roll.cursor).east,ferryPosition(shot.crossingM).east);
      previousEnd = roll.lastMinute;
      assert.equal(roll.expose().score,100);
      assert.equal(roll.expose(),null);
    }
    assert.equal(roll.phase,"complete"); assert.equal(roll.score,300);
  }
});

test("framing and vessel offset score independently, include both edges and give progressively shorter real-time windows", () => {
  const roll = new FerryRoll(); let previousWindow = Infinity;
  for (const shot of FERRY_SHOTS) {
    roll.begin();
    const window = (shot.exitM-shot.entryM) / FERRY_SPEED_MPS / shot.pace;
    assert.ok(window < previousWindow && window > 2); previousWindow = window;
    const entry = roll.departure + shot.entryM/(60*FERRY_SPEED_MPS);
    roll.aim(shot.bearingDeg,shot.elevationDeg);
    roll.advance((entry-roll.cursor)*60/shot.pace-.05);
    assert.equal(roll.expose().score,0); assert.equal(roll.assess().framed,true);
    roll.advance(.05); assert.equal(roll.assess().aligned,true);
    roll.aim(shot.bearingDeg,shot.elevationDeg+shot.aimTolerance+.01);
    assert.equal(roll.expose().score,0);
    roll.aim(shot.bearingDeg,shot.elevationDeg+shot.aimTolerance);
    assert.equal(roll.assess().score,50);
    roll.advance((roll.lastMinute-roll.cursor)*60/shot.pace);
    assert.equal(roll.expose().score,50);
  }
  assert.equal(roll.score,150);
});

test("pause, single steps and retry keep an exact passage without spending another frame of film", () => {
  const roll = new FerryRoll(); roll.begin();
  const start = roll.cursor, shot = roll.shot;
  roll.aim(shot.bearingDeg,shot.elevationDeg);
  roll.setMinute(roll.targetMinute); roll.step();
  for (const bad of [0,-1,NaN,Infinity]) roll.advance(bad);
  near(roll.cursor,start);
  roll.playing = false; roll.advance(999); near(roll.cursor,start);
  roll.step(); near((roll.cursor-start)*60,1);
  roll.playing = true; roll.advance(500);
  assert.equal(roll.phase,"missed"); assert.equal(roll.playing,false);
  assert.equal(roll.expose(),null); assert.equal(roll.score,0);
  roll.begin(); near(roll.cursor,start); near(roll.bearing,shot.bearingDeg);
  roll.advance((roll.targetMinute-start)*60/shot.pace);
  assert.equal(roll.expose().score,100);
  roll.begin(); roll.advance(500); roll.begin();
  assert.equal(roll.index,1); assert.equal(roll.photos.length,1);
});

// Drive the actual classic-script camera. Pan an off-screen mark into the
// lens, then tap the midpoint between its projected roof and ferry deck.
function tapComposition(p, shot) {
  const c = get(p,"view"), boat = ferryPosition(shot.crossingM);
  const roofAndDeck = () => [shot.roof,[boat.east,FERRY_DECK_Y,-boat.north]].map(v =>
    project(v,c.gl.draws.at(-1).vp,c.clientWidth,c.clientHeight));
  let [roof,deck] = roofAndDeck();
  for (let i=0; roof.x < 5 && i<80; i++) { get(p,"left").click(); [roof,deck] = roofAndDeck(); }
  const tap = {button:0,pointerId:1,clientX:(roof.x+deck.x)/2,clientY:(roof.y+deck.y)/2};
  assert.ok(tap.clientX >= 0 && tap.clientX <= c.clientWidth && tap.clientY >= 0 && tap.clientY <= c.clientHeight);
  c.emit("pointerdown",tap); c.emit("pointerup",tap);
}

test("the file entry plays, retries, prints and reviews ferry shots with consistent geometry, wake, sunlight and seasonal air", () => {
  const storage = new MemoryStorage(), p = application({classic:true,storage});
  const date = "2026-06-21", model = new FerryRoll(date);
  changeDate(p,date); get(p,"transit").click();
  assert.equal(get(p,"transit").getAttribute("aria-pressed"),"true");
  assert.equal(get(p,"sunset").textContent,"19:10 HKT"); assert.match(get(p,"climate").textContent,/77%.*82%/);
  const c = get(p,"view"), gl = c.gl, action = get(p,"action");
  const budget = [gl.uploads,gl.buffers.length,gl.programs.length];
  const records = [];
  let now = 0;
  for (const [i,shot] of FERRY_SHOTS.entries()) {
    model.begin(); action.click();
    assert.equal(p.doc.activeElement,c); assert.equal(get(p,"sightline").hidden,false);
    if (i === 1) {
      p.frame(now); now += 40000; p.frame(now);
      assert.equal(get(p,"action-text").textContent,"重試呢一格");
      assert.match(get(p,"feedback").textContent,/已過咗/); assert.equal(get(p,"count").textContent,"1 / 3");
      action.click();
    }
    tapComposition(p,shot);
    action.click(); assert.match(get(p,"feedback").textContent,/未入相冊/);
    p.frame(now);
    now += (model.targetMinute-model.cursor)*60000/shot.pace;
    p.frame(now);
    assert.equal(get(p,"reticle").classList.contains("locked"),true);
    near(parseFloat(get(p,"needle").style.left),50,.01);
    const [sky, reflection, city] = gl.draws.slice(-3);
    const pose = Array.from(city.prog.values.get("uFerry")), expected = ferryPosition(shot.crossingM);
    [expected.east,-expected.north,expected.courseEast,-expected.courseNorth].forEach((v,n) => near(pose[n],v,.001));
    assert.deepEqual(Array.from(sky.prog.values.get("uFerry")),pose);
    assert.deepEqual(Array.from(sky.prog.values.get("uAir")),[.77,.82]);
    assert.deepEqual(Array.from(city.prog.values.get("uAir")),[.77,.82]);
    assert.equal(reflection.vertex,city.vertex);
    const peak = localMetres(SITES.harbour,{latitude:22.275,longitude:114.144},552);
    near(sky.prog.values.get("uPeak")[1],peak.up/Math.hypot(peak.east,peak.north,peak.up));
    records.push({ pose, light:Array.from(city.prog.values.get("uSun")), clock:get(p,"clock").textContent });
    p.key(" ",{target:c});
    assert.match(get(p,"feedback").textContent,/已沖印.*船身離線 0\.0 m/);
    assert.match(get(p,"film").children[i].children[0].children[0].children[0].src,/^data:image\/png/);
    model.move((model.targetMinute-model.cursor)*60);
    model.aim(shot.bearingDeg,shot.elevationDeg); model.expose();
  }
  assert.equal(get(p,"count").textContent,"3 / 3");
  const best = Number(storage.getItem("orbit-atlas.transit.v1."+date)); assert.ok(best >= 290 && best <= 300);
  assert.equal(storage.getItem("orbit-atlas.afterglow.v1."+date),null);
  for (const [i,record] of records.entries()) {
    get(p,"film").children[i].children[0].click();
    assert.deepEqual(Array.from(gl.draws.at(-1).prog.values.get("uFerry")),record.pose);
    assert.deepEqual(Array.from(gl.draws.at(-1).prog.values.get("uSun")),record.light);
    assert.equal(get(p,"clock").textContent,record.clock);
  }
  assert.deepEqual([gl.uploads,gl.buffers.length,gl.programs.length],budget);
  assert.ok(harbourMesh().length/21 < 3500);
  get(p,"roofs").click(); assert.equal(get(p,"count").textContent,"0 / 3");
  get(p,"transit").click(); assert.equal(get(p,"count").textContent,"3 / 3");
  const reopened = environment({storage}); mountHarbourCamera(reopened.doc,reopened.win);
  get(reopened,"transit").click(); changeDate(reopened,date);
  assert.match(get(reopened,"best").textContent,new RegExp(String(best)));
  changeDate(reopened,"2026-12-21"); assert.match(get(reopened,"climate").textContent,/57%.*70%/);
  assert.doesNotMatch(get(reopened,"best").textContent,/同日最佳/);
});

function nudgeToFrame(p, shot) {
  const [az,alt] = get(p,"angles").textContent.split("/").map(parseFloat);
  for (const [delta,negative,positive] of [[shot.bearingDeg-az,"left","right"],[shot.elevationDeg-alt,"down","up"]]) {
    for (let i=0; i<Math.round(Math.abs(delta)); i++) get(p,delta < 0 ? negative : positive).click();
  }
}

test("reduced-motion chart players can sight the moving ferry and finish all three shots one second at a time", () => {
  const p = environment({offline:true,denyStorage:true});
  p.win.matchMedia = () => ({matches:true});
  mountHarbourCamera(p.doc,p.win); get(p,"transit").click();
  for (const shot of FERRY_SHOTS) {
    get(p,"action").click();
    assert.equal(p.frames.size,0); assert.equal(get(p,"step").hidden,false);
    nudgeToFrame(p,shot);
    const boat = get(p,"chart-boat"), start = boat.style.left;
    get(p,"step").click();
    assert.notEqual(boat.style.left,start);
    for (let i=0; i<40 && !get(p,"reticle").classList.contains("locked"); i++) p.key(".",{target:get(p,"view")});
    assert.equal(boat.hidden,false);
    assert.match(get(p,"guide").textContent,/構圖 ✓.*船入線 ✓/);
    get(p,"action").click(); assert.match(get(p,"feedback").textContent,/已沖印/);
  }
  assert.equal(get(p,"count").textContent,"3 / 3");
  assert.match(get(p,"best").textContent,/本頁/);
});

test("switching films and losing graphics pause the approach, and restore the matching boat and clock", () => {
  const p = environment(), c = get(p,"view");
  mountHarbourCamera(p.doc,p.win);
  get(p,"action").click(); p.frame(0); p.frame(2500);
  const roofTime = get(p,"clock").textContent;
  get(p,"transit").click(); get(p,"action").click(); p.frame(3000); p.frame(6000);
  const pose = Array.from(c.gl.draws.at(-1).prog.values.get("uFerry")), ferryTime = get(p,"clock").textContent;
  c.emit("webglcontextlost"); assert.equal(p.frames.size,0);
  assert.equal(get(p,"step").hidden,false);
  c.emit("webglcontextrestored");
  assert.deepEqual(Array.from(c.gl.draws.at(-1).prog.values.get("uFerry")),pose);
  assert.equal(get(p,"chart-boat").hidden,true);
  get(p,"roofs").click(); assert.equal(get(p,"clock").textContent,roofTime);
  assert.equal(get(p,"hold").textContent,"走時"); assert.equal(get(p,"time").disabled,false);
  get(p,"transit").click(); assert.equal(get(p,"clock").textContent,ferryTime);
  assert.equal(p.frames.size,0);
  p.key("p",{target:c}); assert.equal(p.frames.size,1);
  p.win.emit("blur"); assert.equal(p.frames.size,0);
  assert.match(html,/<\/details>\s*<small>[^<]*<span lang="en">\(c\) OpenStreetMap contributors<\/span>/);
});
