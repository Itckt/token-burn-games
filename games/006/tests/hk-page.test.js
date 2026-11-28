'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makePage, html, read } = require('./support/page.js');
const F = require('../js/hk-fieldwork.js');

// The actual page, data and camera run here. Only the GPU sink is replaced;
// hk-scene.test.js separately exercises the full measured scene and GL calls.
function districtPage(options = {}) {
  const p = makePage(options), S = p.api.hkScene, G = p.api.geography;
  const canvas = p.id('hk-canvas'); canvas.clientWidth = 1000; canvas.clientHeight = 600;
  const lower = G.project(G.data.bounds.slice(0,2)), upper = G.project(G.data.bounds.slice(2));
  const bounds = [lower[0],-upper[1],upper[0],-lower[1]];
  const scene = { bounds, center: [300,30,0], terrain: { at: () => 20 }, geography: G,
    walkRoute: G.data.walkRoute, roadLabels: [],
    pois: G.data.pois.map(poi => {
      const [east,north] = G.project(poi.position);
      return { ...poi, position: [east,25,-north], focusPosition: [east,35,-north], focusDistance: 450 };
    }) };
  const views = [], selections = [];
  let creations = 0;
  S.createRenderer = () => {
    creations++;
    return { scene, render: (camera, env) => views.push({ camera: structuredClone(camera), env: structuredClone(env) }),
      project(camera, point) {
        const position = typeof point === 'string' ? scene.pois.find(poi => poi.id === point)?.position : point;
        return position ? S.projectPoint(camera, position, canvas.clientWidth, canvas.clientHeight) : { x: 0, y: 0, visible: false };
      },
      scale: (camera, metres) => metres * 1000 / camera.distance,
      setSelected: id => selections.push(id), dispose() {} };
  };
  const pick = id => p.id('hk-location-list').children.find(button => button.dataset.poi === id).fire('click');
  return { ...p, canvas, views, selections, pick, creations: () => creations };
}

test('the real district is lazy, pauses the running train and returns without a time jump', () => {
  const p = districtPage(); p.run(); p.key('KeyW'); p.run(40);
  assert.equal(p.creations(), 0);
  const before = p.samples.at(-1).ride, draws = p.samples.length;
  p.id('hk-open').fire('click'); p.run(3);
  assert.equal(p.creations(), 1); assert.equal(p.id('hk-dialog').open, true);
  assert.equal(p.id('hk-error').hidden, true);
  assert.equal(p.samples.length, draws); assert.equal(p.frames.size, 0, 'a dry still district does not repaint continuously');
  p.run(1, 600000); assert.equal(p.samples.length, draws);
  p.key('Escape'); assert.equal(p.id('hk-dialog').open, false); p.run();
  assert.equal(p.samples.at(-1).ride.position, before.position);
  assert.equal(p.samples.at(-1).ride.time, before.time);
  p.run(3); assert.ok(p.samples.at(-1).ride.position > before.position);
  p.id('hk-open').fire('click'); p.run(3); assert.equal(p.creations(), 1, 'reopening reuses GPU resources');
});

test('loading can paint before construction and is cancelled if the user closes or hides the page', () => {
  const p = districtPage(); p.run();
  p.id('hk-open').fire('click');
  assert.equal(p.id('hk-loading').hidden,false); assert.equal(p.creations(),0);
  p.id('hk-close').fire('click'); p.run(3); assert.equal(p.creations(),0);
  p.id('hk-open').fire('click'); p.run();
  assert.equal(p.creations(),0, 'the first frame presents the loading message');
  p.doc.hidden=true; p.doc.fire('visibilitychange'); p.run(4);
  assert.equal(p.creations(),0); assert.equal(p.frames.size,0);
  p.doc.hidden=false; p.doc.fire('visibilitychange'); p.run(3);
  assert.equal(p.creations(),1); assert.equal(p.id('hk-loading').hidden,true);
});

test('map controls affect only the district, respect native form keys, and point north correctly', () => {
  const p = districtPage(); p.run(); p.id('hk-open').fire('click'); p.run(3);
  p.canvas.focus(); const tilt = p.views.at(-1).camera.tilt;
  assert.equal(p.key('ArrowUp').defaultPrevented, true); p.run();
  assert.ok(p.views.at(-1).camera.tilt < tilt); assert.equal(p.id('target-value').textContent, '0');
  p.id('hk-minute').focus(); assert.equal(p.key('ArrowRight').defaultPrevented, false);
  p.id('hk-north').fire('click'); p.run();
  assert.equal(p.views.at(-1).camera.yaw, 0);
  assert.match(p.id('hk-north-arrow').style.transform, /rotate\(0\.0deg\)/);
  for (let i = 0; i < 5; i++) p.id('hk-turn-right').fire('click'); p.run();
  const north = parseFloat(p.id('hk-north-arrow').style.transform.slice(7));
  assert.ok(Math.abs(north - 90) < 0.1, 'looking west from the east puts true north on screen right');
  const distance = p.views.at(-1).camera.distance;
  p.id('hk-zoom-in').fire('click'); p.run(); assert.ok(p.views.at(-1).camera.distance < distance);
});

test('touch pinch and cancellation release captures, and manual gestures pause the accelerated route tour', () => {
  const p = districtPage(); p.run(); p.id('hk-open').fire('click'); p.run(3);
  const c = p.canvas, distance = p.views.at(-1).camera.distance;
  c.fire('pointerdown', { button:0, pointerId:1, clientX:300, clientY:200 });
  c.fire('pointerdown', { button:0, pointerId:2, clientX:400, clientY:200 });
  c.fire('pointermove', { pointerId:2, clientX:500, clientY:200 }); p.run();
  assert.ok(p.views.at(-1).camera.distance < distance);
  c.fire('pointercancel', { pointerId:2 }); c.fire('pointercancel', { pointerId:1 });
  assert.equal(c.classList.contains('dragging'), false);
  p.id('hk-walk-toggle').fire('click'); p.run(20,100);
  assert.equal(p.id('hk-walk-toggle').getAttribute('aria-pressed'), 'true');
  assert.ok(Number(p.id('hk-walk-range').value) > 50);
  c.fire('pointerdown', { button:0, pointerId:4, clientX:300, clientY:200 });
  assert.equal(p.id('hk-walk-toggle').getAttribute('aria-pressed'), 'false');
  p.doc.hidden = true; p.doc.fire('visibilitychange');
  assert.equal(c.hasPointerCapture(4), false); assert.equal(p.frames.size, 0);
});

test('the real path tour pauses in the background, ends on the last source node and can replay', () => {
  const p = districtPage(); p.run(); p.id('hk-open').fire('click'); p.run(3);
  p.id('hk-walk-toggle').fire('click'); p.run(20,100);
  const before = Number(p.id('hk-walk-range').value);
  p.doc.hidden = true; p.doc.fire('visibilitychange'); p.run(1,600000);
  p.doc.hidden = false; p.doc.fire('visibilitychange'); p.run();
  assert.equal(Number(p.id('hk-walk-range').value), before);
  p.run(350,100);
  const route = p.api.geography.data.walkRoute, end = p.api.geography.project(route.points.at(-1));
  assert.equal(Number(p.id('hk-walk-range').value), route.lengthMetres);
  assert.equal(p.id('hk-walk-toggle').getAttribute('aria-pressed'), 'false');
  assert.equal(p.id('hk-walk-toggle').textContent, '重新導覽'); assert.equal(p.frames.size,0);
  const target = p.views.at(-1).camera.target;
  assert.ok(Math.abs(target[0] - end[0]) < 1e-7 && Math.abs(target[2] + end[1]) < 1e-7);
  p.id('hk-walk-toggle').fire('click'); p.run(); assert.equal(Number(p.id('hk-walk-range').value),0);
  p.id('hk-close').fire('click'); assert.equal(p.id('hk-walk-toggle').getAttribute('aria-pressed'),'false');
});

test('all three offline climates update real facts and apply light, time and rain to the existing cab', () => {
  const p = districtPage(); p.run();
  for (const [preset, date, rise, set, rain] of [
    ['june','2026-06-21','05:40','19:10',true],
    ['january','2026-01-15','07:05','18:00',false],
    ['november','2026-11-26','06:43','17:38',false]
  ]) {
    p.id('hk-open').fire('click'); p.id('hk-preset').value = preset; p.id('hk-preset').fire('change'); p.run(3);
    assert.equal(p.id('hk-date').textContent,date); assert.match(p.id('hk-sunrise').textContent,new RegExp(rise));
    assert.match(p.id('hk-sunset').textContent,new RegExp(set));
    p.id('hk-minute').value='750'; p.id('hk-minute').fire('input'); p.run();
    assert.equal(p.id('hk-time').textContent,'12:30');
    p.id('hk-apply').fire('click'); p.run();
    const ride = p.samples.at(-1).ride;
    assert.equal(ride.clock.hongKong.date,date); assert.equal(ride.clock.hongKong.presetId,preset);
    assert.equal(ride.weather.rain,rain); assert.equal(p.id('service-clock').textContent,'12:30');
    assert.equal(p.id('shift-name').textContent,'香港 HKT'); assert.equal(p.id('hk-cab-setting').hidden,false);
  }
  p.key('KeyN'); p.run();
  assert.equal(p.samples.at(-1).ride.clock.hongKong,undefined);
  assert.equal(p.id('hk-cab-setting').hidden,true); assert.equal(p.id('shift-name').textContent,'Last train');
});

test('four observations unlock real fact cards and retain notes across a file reload', () => {
  const values = new Map(), storage = { getItem:key=>values.get(key)||null, setItem:(key,value)=>values.set(key,value) };
  const p = districtPage({localStorage:storage}); p.run(); p.id('hk-open').fire('click');
  p.id('hk-mission-start').fire('click');
  assert.ok(p.id('hk-location-list').children.every(button=>/考察點/.test(button.textContent)));
  p.pick('hkbu-wys'); p.id('hk-observe').fire('click'); assert.equal(p.id('hk-progress').textContent,'0 / 4');
  assert.match(p.id('hk-place-facts').textContent,/63\.7 m.*94\.0.*30\.3/);
  assert.match(p.id('hk-place-facts').textContent,/質心/);
  for (const [i,task] of F.TASKS.entries()) {
    p.pick(task.poi); p.id('hk-observe').fire('click'); assert.equal(p.id('hk-progress').textContent,(i+1)+' / 4');
  }
  assert.match(p.id('hk-mission-title').textContent,/四站完成/);
  assert.match(p.id('hk-place-facts').textContent,/400 m.*8 線/);
  const reload = districtPage({localStorage:storage});
  assert.equal(reload.id('hk-progress').textContent,'4 / 4');
  assert.equal(reload.id('hk-mission-start').textContent,'重玩四站考察');
  assert.equal(reload.id('hk-observe').disabled,true);
});

test('graphics loss and storage denial leave geographic facts, mission state and a working return button', () => {
  const p = districtPage({storageError:true}); p.run(); p.id('hk-open').fire('click'); p.run(3);
  p.id('hk-mission-start').fire('click'); p.pick('kowloon-tong'); p.id('hk-observe').fire('click');
  assert.equal(p.canvas.fire('webglcontextlost').defaultPrevented,true);
  assert.equal(p.frames.size,0); assert.equal(p.id('hk-error').hidden,false);
  p.pick('hkbu-wys'); assert.match(p.id('hk-place-name').textContent,/伍宜孫/);
  p.id('hk-observe').fire('click'); assert.equal(p.id('hk-progress').textContent,'2 / 4');
  p.canvas.fire('webglcontextrestored'); p.run(3);
  assert.equal(p.creations(),2); assert.equal(p.id('hk-error').hidden,true);
  assert.equal(p.id('hk-progress').textContent,'2 / 4');
  p.id('hk-close').fire('click'); p.run(); assert.equal(p.doc.activeElement,p.scene);
  const offline = makePage({gl:null,capture:false,storageError:true});
  offline.id('hk-open').fire('click'); offline.run(3); assert.equal(offline.id('hk-error').hidden,false);
  assert.equal(offline.id('hk-walk-toggle').disabled,true);
  offline.id('hk-close').fire('click'); assert.equal(offline.id('hk-dialog').open,false);
});

test('attribution, datum limits and non-live climate labels stay visible in the offline deliverable', () => {
  assert.match(html,/© OpenStreetMap contributors/);
  assert.match(html,/1991–2020 月氣候平均/); assert.match(html,/唔係當日實況或天氣預報/);
  assert.match(html,/原創 2\.352 km 列車環線維持虛構/);
  assert.match(html,/金線係導覽標記，唔表示橋高/);
  const state=F.create({notes:[],completed:true}); assert.equal(state.completed,false);
  assert.doesNotMatch(read('js/hk-experience.js'), /\b(fetch|XMLHttpRequest)\s*\(/);
});
