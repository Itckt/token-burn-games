'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {page}=require('./support/page.js');
const environment=require('../src/hk-environment.js');
const {Renderer}=require('../src/renderer.js');
const {create}=require('../src/harbour-world.js');
const sim=require('../src/simulation.js');
const postcard=require('../src/postcard.js');

function harbour(options={}) {
  const h=page({reduced:true,...options});
  h.win.location={search:'?scene=harbour',href:'index.html?scene=harbour'};
  h.boot();h.settle();assert.deepEqual(h.errors,[]);return h;
}
const bakes=h=>h.gl.draws.filter(d=>d.offscreen).length;
test('the real scene exposes HKT, climate normals and credit without any online data request',()=>{
  const h=harbour();
  assert.equal(h.id('reality-time').textContent,'16:30 HKT');
  assert.equal(h.id('source-credit').hidden,false);
  assert.match(h.id('source-credit').textContent,/© OpenStreetMap contributors/);
  assert.match(h.id('climate-month').textContent,/11 月.*1991–2020/);
  assert.equal(h.id('climate-temp').textContent,'22.2 °C');
  assert.equal(h.id('climate-rain').textContent,'39.3 mm');
  assert.match(h.id('hk-daylight').textContent,/日出 06:43.*日落 17:39.*估算/);
  assert.match(h.id('reality-position').textContent,/22\.29\d{3}°N 114\.16\d{3}°E/);
  const urls=h.id('reality-sources').children.map(a=>a.href);
  assert.ok(urls.includes('https://www.openstreetmap.org/copyright'));
  assert.ok(urls.includes(environment.SOURCES.find(s=>s.id==='solar').url));
  assert.ok(h.id('hk-presets').children.length===3);
  h.id('reality-open').emit('click');h.settle();
  assert.equal(h.id('reality-dialog').open,true);
  h.key('Escape',{key:'Escape'});h.settle();
  assert.equal(h.id('reality-dialog').open,false);
});

test('changing HKT moves the actual Sun and cached shadow projection; unchanged input causes no rebake',()=>{
  const h=harbour(),before=h.uniform('uSun').slice(),count=bakes(h);
  h.id('hk-time').value='540';h.id('hk-time').emit('input');h.settle();
  const morning=h.uniform('uSun');
  assert.ok(morning[0]>0 && before[0]<0,'morning east / afternoon west');
  assert.equal(h.id('reality-time').textContent,'09:00 HKT');
  assert.equal(bakes(h),count+1);
  const expected=environment.sample({date:'2026-11-26',minutes:540}).solar.direction;
  assert.ok(morning.every((v,i)=>Math.abs(v-expected[i])<1e-6));
  h.id('hk-time').emit('input');h.settle();assert.equal(bakes(h),count+1);
  h.id('night').emit('click');h.settle();
  assert.equal(h.id('reality-time').textContent,'20:00 HKT');
  assert.equal(h.uniform('uNight')[0],1);
  h.id('day').emit('click');h.settle();
  assert.equal(h.id('reality-time').textContent,'15:00 HKT');
  assert.equal(h.uniform('uNight')[0],0);
  assert.deepEqual(h.errors,[]);
});

test('season presets pair source-backed monthly data with explicit simulated weather and reject invalid dates',()=>{
  const h=harbour();
  h.id('hk-presets').children[0].emit('click');h.settle();
  assert.equal(h.id('hk-date').value,'2026-06-21');
  assert.equal(h.id('climate-temp').textContent,'28.3 °C');
  assert.equal(h.id('climate-rain').textContent,'491.5 mm');
  assert.equal(h.id('weather').getAttribute('aria-pressed'),'true');
  assert.equal(h.uniform('uWet')[0],1);
  h.id('hk-date').value='2026-02-30';h.id('hk-date').emit('change');h.settle();
  assert.equal(h.id('hk-date').value,'2026-06-21');
  h.id('hk-presets').children[1].emit('click');h.settle();
  assert.equal(h.id('hk-date').value,'2026-12-21');
  assert.equal(h.id('climate-rain').textContent,'28.8 mm');
  assert.equal(h.id('weather').getAttribute('aria-pressed'),'false');
  assert.equal(h.uniform('uWet')[0],0);
});

test('twilight remains a fractional astronomical blend and graphics restoration retains the selected scene time',()=>{
  const h=harbour();
  h.id('hk-time').value='1050';h.id('hk-time').emit('input');h.settle();
  const blend=h.uniform('uNight')[0];
  assert.ok(blend>0 && blend<1);
  h.canvas.emit('webglcontextlost');h.canvas.emit('webglcontextrestored');h.settle();
  assert.equal(h.id('reality-time').textContent,'17:30 HKT');
  assert.ok(Math.abs(h.uniform('uNight')[0]-blend)<1e-9);
  assert.equal(h.id('unavailable').hidden,true);
  assert.deepEqual(h.errors,[]);
});

test('four clock faces use HKT hands and update once per selected minute without rebuilding static geometry',()=>{
  const world=create(),h=page(),renderer=new Renderer(h.canvas,world,h.gl),state=sim.makeState(world.places[0].view);
  state.hkTime=environment.sample({date:'2026-11-26',minutes:180});state.solar=state.hkTime.solar;
  renderer.draw(state);
  assert.equal(world.clockFaces.length,4);
  assert.equal(renderer.clockCount,48);
  const data=renderer.clockBuffer.data.slice(),staticBuffer=renderer.vertices,uploads=h.gl.uploads.filter(u=>u.kind==='buffer').length;
  renderer.draw(state);assert.equal(h.gl.uploads.filter(u=>u.kind==='buffer').length,uploads);
  state.hkTime=environment.sample({date:'2026-11-26',minutes:195});state.solar=state.hkTime.solar;
  renderer.draw(state);
  assert.equal(renderer.vertices,staticBuffer);
  assert.equal(h.gl.uploads.filter(u=>u.kind==='buffer').length,uploads+1);
  assert.notDeepEqual(renderer.clockBuffer.data,data);
  assert.ok(renderer.clockBuffer.data.every(Number.isFinite));
  renderer.dispose();
  assert.ok(h.gl.textures.every(t=>t.deleted) && h.gl.buffers.every(b=>b.deleted));
});

test('the harbour mediump path keeps distant vectors bounded, omits the fictional reflection and preserves sky controls',()=>{
  const h=harbour({highp:false,derivatives:false});
  assert.equal(bakes(h),0);
  const scene=h.gl.programs.find(p=>p.shaders.some(s=>s.source.includes('uniform vec2 uLamps')));
  assert.match(scene.shaders[1].source,/Open harbour water/);
  assert.doesNotMatch(scene.shaders[1].source,/vec2 hit=vPosition\.zy/);
  assert.match(scene.shaders[1].source,/safeDirection\(vPosition-uEye\)/);
  assert.match(scene.shaders[1].source,/safeDistance\(uEye-vPosition\)/);
  assert.doesNotMatch(scene.shaders[1].source,/56\.\*vPosition\.x/);
  const sky=h.gl.programs.find(p=>p.shaders.some(s=>s.source.includes('vec3 ray=normalize(uForward')));
  assert.doesNotMatch(sky.shaders[1].source,/moonDir|\bmd\b|\bcut\b/);
  h.id('hk-time').value='600';h.id('hk-time').emit('input');h.settle();
  assert.ok(h.uniform('uSun')[0]>0);
  assert.equal(bakes(h),0);
  assert.deepEqual(h.errors,[]);
});

test('exported harbour postcards carry selected HKT and OSM attribution in the printable image',()=>{
  const world=create(),h=page(),state=sim.makeState(world.places[0].view);
  state.hkTime=environment.sample({date:'2026-11-26',minutes:990});
  const caption=postcard.caption(world.places[0],state,1),sheet=h.doc.createElement('canvas');
  postcard.print(sheet,h.canvas,caption);
  assert.match(caption.detail,/2026-11-26 16:30 HKT/);
  assert.match(caption.filename,/^harbour-atlas/);
  assert.ok(sheet.pen.text.includes('© OpenStreetMap contributors'));
  assert.ok(sheet.pen.text.includes('CAMPUS ATLAS   /   TSIM SHA TSUI'));
});
