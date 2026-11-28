'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {openPage,ticks,surface,root,html}=require('./support/page');
const district=require('../js/neighbourhood'), context=require('../js/place-context');
const climate=require('../js/hk-climate'),street=require('../js/street');
const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function date(p,id) { p.$('world-date').value=id; p.$('world-date').emit('change'); }
function minute(p,value) { p.$('world-time').value=String(value); p.$('world-time').emit('input'); }
function hands(paper) { return paper.commands.filter(([op])=>op==='rotate').slice(-2).map(([,r])=>r*180/Math.PI); }

test('the shipped game starts at the documented HKT reference with visible OSM credit and statistical labels',()=>{
  const p=openPage({reduced:true});
  assert.deepEqual(p.errors,[]);
  assert.equal(p.$('world-date').value,'autumn'); assert.equal(p.$('world-time-value').textContent,'15:30');
  assert.equal(p.$('shop-time').textContent,'15:30 HKT');
  assert.match(p.$('world-daylight').textContent,/06:43.*17:38/);
  assert.match(p.$('world-normal').textContent,/22\.2°C.*72%.*39\.3 mm/);
  assert.match(p.$('world-time-note').textContent,/1991–2020.*唔係即時天氣/);
  assert.equal(p.$('osm-credit').textContent,'© OpenStreetMap contributors');
  assert.equal(p.$('osm-credit').getAttribute('href'),'https://www.openstreetmap.org/copyright');
  assert.ok(!p.$('osm-credit').hidden); assert.ok(p.$('district-drawer').hidden);
  assert.match(fs.readFileSync(path.join(root,'README.md'),'utf8'),/© OpenStreetMap contributors/);
  assert.doesNotMatch(html,/maps\.google|streetview|unpkg|jsdelivr|cdnjs/i);
});

test('the map projects north up at equal metric scale and exposes all six points without requiring a pointer',()=>{
  const p=openPage({noWebGL:true}), buttons=p.$('district-places').children;
  const center=context.mapPoint(district.origin);
  near(center[0],320); near(center[1],320);
  const north=context.mapPoint([district.origin[0],district.origin[1]+.0001]);
  assert.ok(north[1]<center[1]); near(north[0],center[0]);
  assert.equal(buttons.length,6); p.$('district-toggle').click();
  assert.equal(p.$('district-toggle').getAttribute('aria-expanded'),'true');
  assert.ok(!p.$('district-drawer').hidden);
  for (const [i,place] of district.places.entries()) {
    buttons[i].click(); assert.equal(p.$('place-name').textContent,place.chinese);
    assert.equal(buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length,1);
    if (i) assert.equal(p.$('place-distance').textContent,'距天后廟約 '+Math.round(district.distance(district.origin,place.coordinate))+' 米直線距離 · 非步行路線');
    assert.equal(context.hitTest(...context.mapPoint(place.coordinate)),place.id);
  }
  assert.equal(context.hitTest(NaN,0),null); assert.equal(context.hitTest(0,0),null);
  const paper=p.$('district-map').paper;
  assert.equal(paper.depth,0); assert.ok(paper.texts.includes('50 m'));
  assert.ok(paper.texts.includes('© OpenStreetMap contributors'));
  p.$('district-toggle').click(); assert.ok(p.$('district-drawer').hidden);
});

test('map hit testing uses the displayed rectangle and never selects an unmarked street as a landmark',()=>{
  const p=openPage({noWebGL:true}), canvas=p.$('district-map');
  p.$('district-toggle').click();
  for (const place of district.places) {
    const [x,y]=context.mapPoint(place.coordinate), r=canvas.getBoundingClientRect();
    canvas.emit('click',{clientX:r.left+x/context.SIZE*r.width,clientY:r.top+y/context.SIZE*r.height});
    assert.equal(p.$('place-name').textContent,place.chinese);
  }
  canvas.emit('click',{clientX:p.doc.rect.left,clientY:p.doc.rect.top});
  assert.equal(p.$('place-name').textContent,district.places.at(-1).chinese);
});

test('at the same 18:00 wall-clock time a summer sky stays bright while November reaches twilight',()=>{
  const p=openPage({reduced:true}), resources=p.gl.resources.length;
  p.$('world-six').click(); p.win.tick();
  const november=surface(p).u_night;
  assert.ok(november>.95 && november<1); assert.equal(p.$('world-time-value').textContent,'18:00');
  date(p,'summer'); p.win.tick();
  assert.equal(p.$('world-time-value').textContent,'18:00'); assert.equal(surface(p).u_night,0);
  assert.match(p.$('world-daylight').textContent,/05:40.*19:10/);
  assert.match(p.$('world-normal').textContent,/28\.3°C.*82%.*491\.5 mm/);
  const sun=climate.solarPosition('2026-06-21',1080).directionENU;
  [-sun[0],sun[2],sun[1]].forEach((value,i)=>near(surface(p).u_sun[i],value));
  assert.equal(p.gl.resources.length,resources);
  assert.equal(p.win.frames.size,0);
  date(p,'autumn'); p.win.tick(); near(surface(p).u_night,november);
});

test('chosen minutes move the atlas clock, index clock and portrait together, and postcards retain the chosen HKT',()=>{
  const p=openPage({reduced:true}); p.$('object-list').children[3].click();
  const atlas=p.doc.elements.find(e=>e.tag==='canvas' && e.width===2048);
  minute(p,9*60+17); p.win.tick();
  const expected=climate.wallClockAngles(557);
  for (const paper of [atlas.paper,p.$('object-list').children[3].children[0].paper,p.$('portrait').paper]) {
    const rotations=hands(paper); near(rotations[0],expected.hour); near(rotations[1],expected.minute);
    assert.equal(paper.depth,0);
  }
  assert.equal(p.$('world-time').getAttribute('aria-valuetext'),'09:17 香港時間');
  p.$('postcard-open').click();
  const print=p.$('postcard-print');
  assert.ok(print.paper.texts.includes('油 麻 地   /   YAU MA TEI'));
  assert.ok(print.paper.texts.some(text=>text.includes('2026-11-26  09:17 HKT')));
  assert.match(print.getAttribute('aria-label'),/Yau Ma Tei.*2026-11-26 09:17 HKT/);
  assert.ok(!p.$('postcard-save').hidden);
});

test('rain remains independent of the selected season and night, and legacy window presets resynchronise the clock',()=>{
  const p=openPage({reduced:true}); minute(p,23*60); p.win.tick();
  assert.equal(surface(p).u_night,1); p.$('world-rain').click(); p.win.tick();
  assert.equal(p.$('world-time-value').textContent,'23:00');
  assert.equal(surface(p).u_night,1); assert.equal(surface(p).u_rain,1);
  date(p,'winter'); p.win.tick();
  assert.equal(surface(p).u_night,1); assert.equal(surface(p).u_rain,1);
  p.$('light-evening').click(); p.win.tick();
  assert.equal(p.$('world-time-value').textContent,'18:30');
  assert.equal(surface(p).u_rain,0); assert.equal(surface(p).u_night,1);
  p.$('light-shower').click(); p.win.tick();
  assert.equal(p.$('world-time-value').textContent,'15:30');
  assert.equal(surface(p).u_night,0); assert.equal(surface(p).u_rain,1);
  p.$('world-sunset').click(); p.win.tick();
  assert.equal(p.$('world-time-value').textContent,'17:45');
  assert.ok(surface(p).u_night>0 && surface(p).u_night<.15);
  assert.equal(surface(p).u_rain,1);
});

test('time and geography work without WebGL and survive graphics loss with the selected clock and season',()=>{
  const fallback=openPage({noWebGL:true});
  date(fallback,'summer'); minute(fallback,543);
  assert.equal(fallback.$('world-time-value').textContent,'09:03');
  assert.equal(fallback.$('world-date').value,'summer');
  fallback.$('object-list').children[3].click();
  assert.deepEqual(hands(fallback.$('portrait').paper),[271.5,18]);
  assert.equal(fallback.win.frames.size,0); assert.deepEqual(fallback.errors,[]);

  const p=openPage({reduced:true});
  p.$('scene').emit('webglcontextlost'); date(p,'summer'); minute(p,600);
  p.doc.gl=null; p.$('scene').emit('webglcontextrestored'); p.win.tick();
  assert.deepEqual(p.errors,[]); assert.ok(p.$('scene-error').hidden);
  assert.equal(p.$('world-time-value').textContent,'10:00');
  const sun=climate.solarPosition('2026-06-21',600).directionENU;
  [-sun[0],sun[2],sun[1]].forEach((value,i)=>near(surface(p).u_sun[i],value));
  assert.equal(p.doc.gl.draws.filter(d=>d.name==='shadow').length,1);
  assert.equal(p.win.frames.size,0);
});

test('real twilight targets survive reduced-motion changes and invalid environments leave light untouched',()=>{
  const p=openPage(); p.$('world-sunset').click(); ticks(p,3);
  const target=climate.solarPosition('2026-11-26',17*60+38).night;
  p.win.motion.matches=true; p.win.motion.emit('change'); p.win.tick();
  near(surface(p).u_night,target); assert.equal(p.win.frames.size,0);
  p.win.motion.matches=false; p.win.motion.emit('change'); ticks(p,50);
  near(surface(p).u_night,target);
  const light=street.createLight(), before=JSON.stringify(light);
  for (const args of [[NaN,0],[0,Infinity],[-1,0],[0,2]]) {
    assert.equal(street.setEnvironment(light,...args),false); assert.equal(JSON.stringify(light),before);
  }
  street.setEnvironment(light,1,.4,true); assert.equal(light.night,.4); assert.equal(light.rain,1);
  street.setLight(light,'afternoon',true); assert.equal(light.target,undefined); assert.equal(light.night,0);
});

test('the same twilight time has the same solar direction whether reached from morning or afternoon',()=>{
  const p=openPage({reduced:true});
  p.$('world-morning').click(); p.win.tick(); p.$('world-sunset').click(); p.win.tick();
  const fromMorning=surface(p).u_sun.slice(), night=surface(p).u_night;
  p.$('world-afternoon').click(); p.win.tick(); p.$('world-sunset').click(); p.win.tick();
  const fromAfternoon=surface(p).u_sun;
  fromMorning.forEach((value,i)=>near(fromAfternoon[i],value));
  assert.ok(fromAfternoon[1]<0,'the geometric sun is below the horizon at official sunset');
  near(surface(p).u_night,night);
  const shaders=require('../js/shaders');
  assert.match(shaders.surface.fragment,/solarBeam = smoothstep\(0\.0, 0\.035, u_sun\.y\)/);
  assert.match(shaders.surface.fragment,/direct = .*solarBeam/);
  assert.match(shaders.surface.fragment,/glint = .*solarBeam/);
});

test('rapid time input batches GPU work once per frame and an immediate postcard flushes the latest clock and sun',()=>{
  const p=openPage({reduced:true}), gl=p.gl;
  const resources=gl.resources.length, original=gl.texImage2D.bind(gl);
  let uploads=0;
  gl.texImage2D=(...args)=>{ if (args.length===6) uploads++; return original(...args); };
  for (let value=600;value<660;value++) minute(p,value);
  assert.equal(uploads,0); assert.equal(gl.draws.filter(d=>d.name==='shadow').length,1);
  p.win.tick();
  assert.equal(uploads,1); assert.equal(gl.draws.filter(d=>d.name==='shadow').length,2);
  assert.equal(gl.resources.length,resources); assert.equal(p.win.frames.size,0);
  minute(p,700); p.$('postcard-open').click();
  assert.equal(uploads,2); assert.equal(gl.draws.filter(d=>d.name==='shadow').length,3);
  assert.equal(p.win.frames.size,0);
  const expected=climate.solarPosition('2026-11-26',700).directionENU;
  [-expected[0],expected[2],expected[1]].forEach((value,i)=>near(surface(p).u_sun[i],value));
  const atlas=p.doc.elements.find(e=>e.tag==='canvas' && e.width===2048), rotations=hands(atlas.paper);
  near(rotations[0],350); near(rotations[1],240);
  assert.ok(p.$('postcard-print').paper.texts.some(text=>text.includes('11:40 HKT')));
});

test('a night-rain postcard keeps the night palette as well as the rainy scene and selected timestamp',()=>{
  const postcard=require('../js/postcard'), p=openPage({reduced:true});
  minute(p,1380); p.$('world-rain').click(); p.win.tick();
  p.$('postcard-open').click();
  const paper=p.$('postcard-print').paper;
  assert.ok(paper.texts.some(text=>text.includes('NIGHT RAIN')));
  assert.ok(paper.texts.some(text=>text.includes('23:00 HKT')));
  assert.ok(paper.colors.has('#747178') && paper.colors.has('#384554'));
  assert.deepEqual(postcard.colorsFor({mode:'shower',rain:1,night:1}),postcard.colorsFor({mode:'evening'}));
  assert.notDeepEqual(postcard.colorsFor({mode:'shower',rain:1,night:1}),postcard.colorsFor({mode:'shower'}));
});
