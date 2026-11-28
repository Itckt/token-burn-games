'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Bus = require('../js/bus-run'), P = require('../js/place'), A = require('../js/arena');
const M = require('../js/math'), models = require('../js/models'), {STEP, FixedClock} = require('../js/battle');
const source = require('../data/osm-hkbu-selected.json').features;
const near = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual-expected) <= tolerance, actual + ' vs ' + expected);

test('the 208 course follows three joined OSM one-way centerlines and serves real KMB platforms in order', () => {
  const coords = [];
  for (const id of [34360972,832492633,34360971]) {
    const way = P.ROADS.find(r => r.source.id === id);
    assert.equal(way.en, 'Broadcast Drive');
    assert.ok(way.oneway && way.direction === 1);
    if (coords.length) near(P.distanceMeters(coords.at(-1), way.points[0]), 0);
    coords.push(...way.points.slice(coords.length ? 1 : 0));
  }
  assert.deepEqual(Bus.path.map(p => [p.x,p.z]), coords);
  let length = 0;
  coords.forEach((p,i) => {
    if (i) length += P.distanceMeters(coords[i-1],p);
    near(Bus.path[i].meters, length);
    assert.deepEqual(Bus.centerAt(length), {x:p[0],z:p[1]});
  });
  assert.deepEqual(Bus.stops.map(s => s.source.id), [1705682827,2414714376,7821587814]);
  for (const [index, stop] of Bus.stops.entries()) {
    const raw = source.find(r => r.type === 'node' && r.id === stop.source.id);
    assert.equal(raw.tags.network, 'KMB');
    assert.equal(raw.tags.route_ref, '208');
    assert.deepEqual([stop.x,stop.z], P.project(...raw.coordinates));
    near(stop.meters, [32.54,194.31,334.82][index], .01);
    assert.ok(P.distanceMeters(stop, Bus.centerAt(stop.meters)) < 7);
    assert.ok(P.distanceMeters(stop, Bus.poseAt(stop.meters)) < P.distanceMeters(stop, Bus.centerAt(stop.meters)));
  }
  const house = P.LANDMARKS.find(p => p.id === 'rthk-tv-house');
  assert.deepEqual(house.sourceIds, ['way/209452109']);
  assert.ok(P.distanceMeters(house, Bus.stops[2]) < 30);
});

test('bus positions use metres, left-hand traffic and a continuous heading at joins', () => {
  for (let m = 0; m <= Bus.finishMeters; m += .5) {
    const p = Bus.poseAt(m), center = Bus.centerAt(m);
    near(P.distanceMeters(center,p), 1.6);
    assert.ok((p.x-center.x) * Math.cos(p.yaw) - (p.z-center.z) * Math.sin(p.yaw) > 0);
    assert.ok(P.distanceMeters(p,Bus.poseAt(m+.01)) < .1);
  }
  assert.deepEqual(Bus.centerAt(-500), Bus.centerAt(0));
  assert.deepEqual(Bus.centerAt(1e4), Bus.centerAt(Bus.path.at(-1).meters));
});

test('automatic acceleration and braking integrate the indicated stopping distance and preserve a paused run', () => {
  const run = Bus.create(), still = structuredClone(run);
  Bus.step(run,STEP);
  assert.deepEqual(run, still);
  Bus.command(run);
  for (let i=0; i<90; i++) Bus.step(run,STEP);
  near(run.speed,6.6);
  near(run.meters,9.9);
  const projected = run.meters + Bus.stoppingDistance(run.speed);
  Bus.command(run);
  Bus.pause(run);
  const paused = structuredClone(run);
  Bus.step(run,1);
  assert.deepEqual(run,paused);
  Bus.command(run);
  assert.equal(run.braking,true,'resume preserves the brake');
  for (let i=0; i<100; i++) Bus.step(run,STEP);
  assert.equal(run.speed,0);
  near(run.meters,projected);
  assert.deepEqual(run.served,[],'stopping short cannot board passengers');
  const before = structuredClone(run);
  for (const dt of [0,-1,NaN,Infinity]) Bus.step(run,dt);
  assert.deepEqual(run,before);
});

test('only a full stationary second within the active bay earns a stop, once', () => {
  const run = Bus.create('timetable');
  Object.assign(run,{phase:'running', meters:Bus.stops[0].meters-4, braking:true});
  for (let i=0; i<29; i++) Bus.step(run,STEP);
  assert.equal(run.served.length,0);
  Bus.command(run);
  assert.equal(run.dwell,0,'releasing before boarding ends resets the dwell');
  Bus.step(run,STEP);
  Bus.command(run);
  for (let i=0; i<30; i++) Bus.step(run,STEP);
  assert.equal(run.served.length,0,'braking time itself cannot count as dwell time');
  Bus.step(run,STEP);
  assert.equal(run.served.length,1);
  near(run.served[0].error,-4,.01);
  for (let i=0; i<300; i++) Bus.step(run,STEP);
  assert.equal(run.served.length,1);
  assert.equal(run.phase,'running');
});

test('an overshoot waits for a retry, preserves prior boardings and charges the timed duty for the recovery', () => {
  const run = Bus.create('timetable'), first = {error:.25, elapsed:8};
  Object.assign(run,{phase:'running', elapsed:26, served:[first], meters:Bus.stops[1].meters+4, speed:7, braking:false});
  Bus.step(run,STEP);
  assert.equal(run.phase,'missed');
  const missed = structuredClone(run);
  Bus.step(run,30);
  assert.deepEqual(run,missed);
  Bus.command(run);
  near(run.elapsed,missed.elapsed+Bus.RETRY_COST);
  near(run.meters,Bus.stops[1].meters-40);
  assert.equal(run.prevMeters,run.meters);
  assert.deepEqual(run.served,[first]);
  assert.equal(run.misses,1);
  assert.ok(!run.braking && run.speed === 0 && run.phase === 'running');
  Object.assign(run,{phase:'missed',elapsed:58});
  Bus.command(run);
  assert.equal(run.phase,'late');
  assert.equal(run.elapsed,60);
});

test('boarding the final stop on the deadline wins, falling one tick short loses, and practice has no clock limit', () => {
  for (const [dwell, expected] of [[1-STEP,'complete'],[1-2*STEP,'late']]) {
    const run = Bus.create('timetable');
    Object.assign(run,{phase:'running', elapsed:60-STEP, meters:Bus.finishMeters, served:[{},{}], dwell});
    Bus.step(run,STEP);
    assert.equal(run.phase,expected);
    near(run.elapsed,60);
    const final = structuredClone(run);
    Bus.command(run);
    Bus.step(run,STEP);
    assert.deepEqual(run,final);
  }
  const practice = Bus.create();
  Object.assign(practice,{phase:'running',elapsed:85});
  Bus.step(practice,STEP);
  assert.equal(practice.phase,'running');
});

test('stopping on the brake cue clears both duties and yields the same trip at 30, 60 and 120 Hz', () => {
  const results = [];
  for (const duty of Object.keys(Bus.DUTIES)) for (const hz of [30,60,120]) {
    const run = Bus.create(duty), clock = new FixedClock();
    Bus.command(run);
    for (let frame=0; frame<hz*60 && run.phase === 'running'; frame++) {
      clock.advance(1/hz, dt => {
        if (run.phase !== 'running') return;
        const gap = Bus.stops[run.served.length].meters-run.meters;
        if ((!run.braking && gap-Bus.stoppingDistance(run.speed)<=2) ||
            (run.braking && !run.speed && gap>Bus.DUTIES[duty].tolerance)) Bus.command(run);
        Bus.step(run,dt);
      });
    }
    assert.equal(run.phase,'complete');
    assert.ok(run.elapsed<55 && run.elapsed>35);
    assert.ok(run.served.every(s=>Math.abs(s.error)<=2));
    results.push(run.served);
  }
  results.forEach(result=>assert.deepEqual(result,results[0]));
});

test('both route cameras frame the bus across the trip, and the fixed overview includes all mapped platforms', () => {
  for (const [w,h] of [[320,290],[875,385],[1200,440]]) {
    const overview = A.busCamera(w,h,0,true);
    assert.deepEqual(overview.vp,A.busCamera(w,h,Bus.finishMeters,true).vp);
    for (const stop of Bus.stops) {
      assert.ok(M.transformPoint(overview.vp,[stop.x,P.GROUND_Y+.2,stop.z]).every(n=>Math.abs(n)<1));
    }
    for (let m=0; m<=Bus.finishMeters; m+=2) for (const wide of [true,false]) {
      const camera = wide ? overview : A.busCamera(w,h,m,false), bus=Bus.poseAt(m);
      const [x,y,z] = M.transformPoint(camera.vp,[bus.x,P.GROUND_Y+.22,bus.z]);
      assert.ok(Math.abs(x)<.95 && Math.abs(y)<.95 && Math.abs(z)<1);
    }
  }
});

test('the simplified district and all active bus scenery stay inside the static geometry budget', () => {
  const city = A.city(), road = A.busRoad(), bus = models.doubleDecker(), bay = models.busBay();
  for (const mesh of [road,bus,bay]) {
    assert.equal(mesh.length%30,0);
    assert.ok(mesh.every(Number.isFinite));
  }
  assert.ok(city.length/30<35000);
  assert.ok((city.length + A.board().length)/30<53000);
  assert.ok((road.length + bus.length + 3*bay.length)/30 < 1200);
  for (let i=4; i<road.length; i+=10) assert.ok(road[i]>.99,'route paint faces the sky');
});
