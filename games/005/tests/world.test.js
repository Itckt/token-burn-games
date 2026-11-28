'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createPage,html} = require('./support/page.cjs');
const {Graphics} = require('./support/graphics.cjs');
const G = require('../js/hk-geography.js');
const World = require('../js/world.js');

const text = (p,id) => p.byId(id).textContent;
const pressed = (p,id) => p.byId(id).getAttribute('aria-pressed') === 'true';
const district = p => p.byId('street-map').getAttribute('data-district');
const overlaps = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
function close(actual,expected,tolerance=1e-7,message='') {
  assert.ok(Math.abs(actual-expected)<=tolerance,`${message}: ${actual} differs from ${expected}`);
}
function page(options={}) {
  const p=createPage({noGL:true,reduced:true,...options});
  Object.assign(p.byId('arcade-diagram'),{clientWidth:300,clientHeight:94});
  return p;
}
function openRoute(p) {
  assert.ok(p.click('mode-arcade'));
  assert.ok(p.click('game-route'));
}
function preview(p,index) {
  p.byId('world-stops').children[index].emit('click');
}
function courier(p) {
  return p.byId('street-map').children.find(el=>el.getAttribute('class')==='map-courier');
}
function markerPosition(p) {
  const match=/^translate\(([-\d.]+) ([-\d.]+)\)$/.exec(courier(p).getAttribute('transform'));
  assert.ok(match,'the courier has a finite SVG translation');
  return match.slice(1).map(Number);
}
function assertMarker(p,index,progress,view='overview') {
  const layout=World.layout(index,view),sample=G.sampleRoute(index,progress);
  const expected=layout.fit.map(sample.coord),actual=markerPosition(p);
  close(Number(courier(p).getAttribute('data-progress')),progress,0.0000006,'route progress');
  actual.forEach((v,axis)=>close(v,expected[axis],0.006,'courier coordinate '+axis));
  close(Number(p.byId('street-map').getAttribute('data-metres-per-pixel')),1/layout.fit.scale,0.0000006,'map scale');
  assert.equal(district(p),G.stops[index].id);
}

test('every local and overview map uses the same metric scale on both axes with north at the top', () => {
  for (const view of ['local','overview']) for (let index=0;index<G.stops.length;index++) {
    const map=World.layout(index,view),origin=G.project(G.stops[index].coord);
    const centre=map.fit.map(G.stops[index].coord);
    const east=map.fit.map(G.unproject([origin[0]+100,origin[1]]));
    const north=map.fit.map(G.unproject([origin[0],origin[1]+100]));
    assert.ok(east[0]>centre[0],`${view} ${index}: east is right`);
    assert.ok(north[1]<centre[1],`${view} ${index}: north is up`);
    close(east[1],centre[1]); close(north[0],centre[0]);
    close(east[0]-centre[0],centre[1]-north[1],1e-7,'isotropic metre scale');
    close(east[0]-centre[0],100*map.fit.scale,1e-7,'100 metre displacement');
    assert.ok(map.roads.length>5,'real context roads remain visible');
    assert.equal(map.routePaths.filter(r=>r.active).length,1);
    assert.equal(map.routePaths.find(r=>r.active).index,index);
  }
});

test('all five street views include their main stop and associated landmark, including the whole source outline', () => {
  for (const [index,stop] of G.stops.entries()) {
    const map=World.layout(index,'local'),landmarks=G.landmarks.filter(l=>stop.landmarkIds.includes(l.id));
    assert.ok(landmarks.length>0);
    assert.ok(map.stops.some(s=>s.id===stop.id),'selected stop is visible');
    assert.ok(map.labels.some(l=>l.kind==='stop' && l.text===stop.name),'selected stop is labelled');
    for (const landmark of landmarks) {
      assert.ok(map.landmarks.some(l=>l.id===landmark.id),`${stop.name}: ${landmark.name} is visible`);
      assert.ok(map.labels.some(l=>l.kind==='landmark' && l.text===(landmark.id==='campus'?'善衡校園附近':landmark.name)),
        `${stop.name}: associated landmark has its own label`);
      for (const coord of [stop.coord,landmark.coord,...landmark.outline]) {
        const [x,y]=G.project(coord);
        assert.ok(x>=map.box.minX && x<=map.box.maxX && y>=map.box.minY && y<=map.box.maxY,
          `${stop.name}: the declared view contains the whole reference geometry`);
        const [px,py]=map.fit.map(coord);
        assert.ok(px>=31.99 && px<=World.width-31.99 && py>=31.99 && py<=World.height-31.99,
          'reference points and boundaries retain the map padding');
      }
    }
  }
});

test('scale bars represent their displayed metres and label rectangles never collide with one another or the map key', () => {
  const reserved=[{x:World.width-57,y:7,w:48,h:68},{x:12,y:World.height-48,w:230,h:43}];
  for (const view of ['local','overview']) for (let index=0;index<G.stops.length;index++) {
    const map=World.layout(index,view),s=map.scale,origin=G.project(G.stops[index].coord);
    const a=map.fit.map(G.unproject(origin)),b=map.fit.map(G.unproject([origin[0]+s.metres,origin[1]]));
    close(Math.hypot(b[0]-a[0],b[1]-a[1]),s.pixels,1e-7,'scale key geometry');
    close(parseFloat(s.label)*(s.label.endsWith('km')?1000:1),s.metres,1e-9,'scale key units');
    assert.ok(s.pixels>0 && s.pixels<=140);
    assert.ok(map.labels.length>=5,'collision avoidance must not remove all useful labels');
    for (const [i,label] of map.labels.entries()) {
      const r=label.rect;
      assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=World.width && r.y+r.h<=World.height);
      for (const other of map.labels.slice(i+1)) assert.equal(overlaps(r,other.rect),false,
        `${view} ${index}: ${label.text} overlaps ${other.text}`);
      for (const key of reserved) assert.equal(overlaps(r,key),false,`${label.text} covers the north arrow or scale`);
      if (label.kind!=='road') assert.ok(r.h>=31,'reserve room for the larger phone destination labels');
    }
    if (view==='overview') assert.equal(map.labels.filter(l=>l.kind==='stop').length,5,'all five district names survive');
  }
});

test('the offline weather controls keep their reference dates and use the correct autumn and summer sunset presets', () => {
  const p=page({noGL:false});
  assert.equal(text(p,'world-time-value'),'19:30 HKT');
  assert.equal(text(p,'world-temperature'),'22.2°C');
  assert.equal(text(p,'world-humidity'),'相對濕度 72%');
  assert.equal(text(p,'world-rainfall'),'月平均總雨量 39.3 mm');
  assert.match(text(p,'world-solar'),/^2026-11-26 · 日出 06:43 \/ 日落 17:38（HKT）$/);
  assert.match(html,/1991–2020 氣候常值；非即時天氣/);
  assert.equal(p.context.CupWeather.state().live,false);
  p.frame(0); assert.equal(p.frame(987654321),0);
  assert.equal(text(p,'world-time-value'),'19:30 HKT','wall-clock time must not advance the fixed offline scene');

  assert.ok(p.click('world-sunset'));
  assert.equal(text(p,'world-time-value'),'17:38 HKT');
  assert.equal(Number(p.byId('world-time').value),1058);
  assert.equal(pressed(p,'world-sunset'),true);
  assert.equal(p.byId('stage').getAttribute('data-daylight'),'twilight');
  assert.equal(pressed(p,'mode-arcade'),true,'a deliberate street preview opens its scene');

  assert.ok(p.input('world-climate','summer','change'));
  assert.equal(text(p,'world-temperature'),'28.3°C');
  assert.equal(text(p,'world-humidity'),'相對濕度 82%');
  assert.equal(text(p,'world-rainfall'),'月平均總雨量 491.5 mm');
  assert.match(text(p,'world-solar'),/^2026-06-21 · 日出 05:40 \/ 日落 19:10（HKT）$/);
  assert.ok(p.click('world-sunset'));
  assert.equal(text(p,'world-time-value'),'19:10 HKT');
  assert.equal(Number(p.byId('world-time').value),1150);
  assert.equal(p.byId('world-time').getAttribute('aria-valuetext'),'19:10 香港時間');
  p.click('world-noon'); assert.equal(text(p,'world-time-value'),'12:25 HKT');
  assert.equal(p.byId('stage').getAttribute('data-daylight'),'day');
  p.click('world-night'); assert.equal(text(p,'world-time-value'),'19:30 HKT');

  assert.equal(p.byId('street-rain').hidden,true);
  p.click('world-rain');
  assert.equal(pressed(p,'world-rain'),true);
  assert.equal(text(p,'world-rain'),'雨景示意：開');
  assert.equal(p.byId('street-rain').hidden,false);
  assert.match(text(p,'street-stage-detail'),/雨景示意/);
  assert.equal(text(p,'world-rainfall'),'月平均總雨量 491.5 mm','rain switch must not change the climate normal');
  p.click('mode-lesson'); assert.equal(p.byId('street-rain').hidden,true);
  p.click('mode-arcade'); assert.equal(p.byId('street-rain').hidden,false);
  p.click('world-rain'); assert.equal(p.byId('street-rain').hidden,true);
  assert.equal(pressed(p,'world-rain'),false);
});

test('all five previews are independent of orders, and follow returns to order districts zero, two and four', () => {
  const p=page();
  assert.equal(p.byId('world-stops').children.length,5);
  for (const [index,stop] of G.stops.entries()) {
    preview(p,index);
    assert.equal(district(p),stop.id);
    assert.equal(pressed(p,'world-follow'),false);
    assert.equal(p.byId('street-map').getAttribute('data-map-view'),'local');
    assert.match(text(p,'street-stage-name'),new RegExp('^'+stop.name+' ·'));
    assert.equal(text(p,'order-progress'),'訂單 1 / 3','preview does not consume an order');
    assert.equal(courier(p).getAttribute('visibility'),'hidden','a preview must not cover the numbered stop');
    p.byId('world-stops').children.forEach((button,i)=>assert.equal(button.getAttribute('aria-pressed'),String(i===index)));
  }
  p.click('world-follow');
  assert.equal(district(p),G.stops[0].id);
  assert.equal(pressed(p,'world-follow'),true);
  p.input('order-diameter',84); p.click('order-submit'); p.click('order-next');
  assert.equal(district(p),G.stops[2].id);
  assert.equal(text(p,'order-progress'),'訂單 2 / 3');

  preview(p,1);
  p.input('order-diameter',87); p.click('order-submit'); p.click('order-next');
  assert.equal(district(p),G.stops[1].id,'manual preview holds while the underlying order advances');
  assert.equal(text(p,'order-progress'),'訂單 3 / 3');
  p.click('world-follow'); assert.equal(district(p),G.stops[4].id);
  p.input('order-diameter',91); p.click('order-submit');
  assert.equal(text(p,'order-score'),'300 分');
  assert.equal(district(p),G.stops[4].id);
  p.click('order-restart'); assert.equal(district(p),G.stops[0].id);
});

test('the moving courier follows the curved centreline and feedback remains on the road just completed', () => {
  const p=page(); openRoute(p); p.click('route-start'); p.frame(0);
  assert.equal(pressed(p,'atlas-overview'),true);
  assert.equal(courier(p).getAttribute('visibility'),'visible');
  assertMarker(p,0,0);
  p.frame(750); assertMarker(p,0,0.25);
  p.key(' ',{target:p.byId('route-action')});
  assert.equal(text(p,'route-score'),'100 分');
  assertMarker(p,0,0.25);
  p.frame(1175); assertMarker(p,0,0.625);
  assert.match(text(p,'route-location'),/^九龍塘/);
  p.frame(1650); assertMarker(p,1,0);
  assert.match(text(p,'route-location'),/^太子/);

  p.frame(1950); assertMarker(p,1,0.1);
  p.frame(2400); assertMarker(p,1,0.25);
  const route=G.routes[1],fit=World.layout(1,'overview').fit;
  const straight=route.points[0].map((v,axis)=>v+(route.points.at(-1)[axis]-v)*0.25);
  const wrongPixel=fit.map(straight),actual=markerPosition(p);
  assert.ok(Math.hypot(actual[0]-wrongPixel[0],actual[1]-wrongPixel[1])>10,
    'a straight interpolation would cut across blocks instead of following Waterloo Road');

  let stamp=2400;
  for (let index=1;index<5;index++) {
    if (index>1) { stamp+=750; p.frame(stamp); }
    assertMarker(p,index,0.25);
    p.key(' ',{target:p.byId('route-action')});
    assert.equal(district(p),G.stops[index].id,'settlement keeps the just-completed district');
    stamp+=900; p.frame(stamp);
    assertMarker(p,index===4?4:index+1,index===4?1:0);
  }
  assert.equal(text(p,'route-score'),'600 分');
  assert.equal(text(p,'route-progress'),'已跑 5 / 5 段');
  assert.equal(p.frames.size,0,'a completed route stops animating');
});

test('weather and district inspection pause a live timing attempt without changing its clock, score or hearts', () => {
  const changes=[
    ['sunset',p=>p.click('world-sunset')],
    ['climate',p=>p.input('world-climate','summer','change')],
    ['time slider',p=>p.input('world-time',800)],
    ['rain',p=>p.click('world-rain')],
    ['district preview',p=>preview(p,4)]
  ];
  for (const [reason,change] of changes) {
    const p=page(); openRoute(p); p.click('route-start'); p.frame(0); p.frame(600);
    const cursor=p.byId('timing-cursor').style.left;
    change(p); p.frame(100000);
    assert.equal(pressed(p,'route-pause'),true,reason);
    assert.equal(p.byId('route-action').disabled,true,reason);
    assert.equal(p.byId('timing-cursor').style.left,cursor,reason);
    assert.equal(text(p,'route-score'),'0 分',reason);
    assert.equal(text(p,'route-lives'),'機會 ♥♥♥',reason);
    assert.equal(p.frames.size,0,reason+' should settle without an idle animation loop');
    p.click('world-follow'); p.frame(150000);
    assert.equal(pressed(p,'route-pause'),true,'follow changes the view, not the pause state');
    assertMarker(p,0,0.2);
    p.click('route-pause'); p.frame(200000);
    assert.equal(p.byId('timing-cursor').style.left,cursor,'resume discards time spent inspecting');
    p.frame(200150); p.key(' ',{target:p.byId('route-action')});
    assert.equal(text(p,'route-score'),'100 分',reason+' preserves a valid perfect tap');
    assert.equal(text(p,'route-lives'),'機會 ♥♥♥',reason);
  }
});

test('inspection also holds the feedback journey until an explicit resume without awarding a second score', () => {
  const p=page(); openRoute(p); p.click('route-start'); p.frame(0); p.frame(750);
  p.click('route-action'); p.frame(950);
  const progress=0.25+0.75*200/850;
  assertMarker(p,0,progress);
  p.click('world-rain'); p.frame(100000);
  assertMarker(p,0,progress);
  assert.equal(text(p,'route-score'),'100 分');
  p.byId('route-action').emit('click');
  assert.equal(text(p,'route-score'),'100 分','a queued tap while paused feedback is harmless');
  assert.equal(p.frames.size,0);
  p.click('route-pause'); p.frame(200000); assertMarker(p,0,progress);
  p.frame(200400); assertMarker(p,0,0.25+0.75*600/850);
  p.frame(200700); assertMarker(p,1,0);
  assert.equal(text(p,'route-score'),'100 分');
  assert.equal(text(p,'route-lives'),'機會 ♥♥♥');
});

test('animation changes only the courier while the static SVG survives frames and weather changes', () => {
  const p=page(); openRoute(p);
  const map=p.byId('street-map'),originalChildren=[...map.children],originalMarker=courier(p);
  const replace=map.replaceChildren;
  let rebuilds=0;
  map.replaceChildren=function(...children) { rebuilds++; return replace.apply(this,children); };
  p.click('route-start'); p.frame(0);
  const first=originalMarker.getAttribute('transform');
  for (const stamp of [100,200,300,400,500,600]) p.frame(stamp);
  assert.notEqual(originalMarker.getAttribute('transform'),first);
  assert.equal(rebuilds,0,'timing frames do not rebuild hundreds of road paths');
  assert.deepEqual(map.children,originalChildren,'all static SVG groups retain identity');
  p.click('world-sunset'); p.frame(10000);
  p.click('world-rain'); p.frame(20000);
  assert.equal(rebuilds,0,'lighting and rain have no effect on map geometry');
  assert.equal(courier(p),originalMarker);
  p.click('atlas-local'); assert.equal(rebuilds,1,'a different geographic extent rebuilds once');
  p.frame(30000); assert.equal(rebuilds,1);
  p.click('atlas-local'); assert.equal(rebuilds,1,'selecting the current extent is idempotent');
  preview(p,2); assert.equal(rebuilds,2,'a changed district builds its new context once');
  p.frame(40000); assert.equal(rebuilds,2);
});

test('SVG map, street labels and reference weather stay usable without WebGL or canvas and settle with no idle frames', () => {
  const p=page({no2D:true}),warningCount=p.warnings.length;
  p.frame(0);
  assert.equal(p.byId('model-error').hidden,false);
  assert.equal(p.byId('street-map').children.length>5,true);
  assert.equal(p.frames.size,0);
  for (const [index,stop] of G.stops.entries()) {
    preview(p,index); p.frame(1000*(index+1));
    assert.equal(district(p),stop.id);
    assert.equal(p.byId('street-map').getAttribute('aria-label').includes(stop.name),true);
    assert.equal(text(p,'world-roads'),'本段街道：'+G.routes[index].streetNames.join(' → '));
    assert.match(text(p,'world-distance'),/^約 [\d.]+ (m|km)$/);
    assert.equal(p.frames.size,0);
  }
  p.input('world-climate','summer','change'); p.click('world-sunset'); p.click('world-rain'); p.frame(10000);
  assert.equal(text(p,'world-time-value'),'19:10 HKT');
  assert.equal(pressed(p,'world-rain'),true,'the weather choice is retained for a later graphics recovery');
  assert.equal(p.byId('street-rain').hidden,true,'decorative rain must not obscure the accessible fallback');
  assert.equal(p.byId('street-stage-caption').hidden,true);
  assert.equal(p.byId('game-stage-hint').hidden,true);
  assert.equal(p.frames.size,0,'the rain illustration must not create a hidden animation clock');
  p.click('world-follow'); openRoute(p); p.click('route-start'); p.frame(20000); p.frame(20750);
  assertMarker(p,0,0.25);
  p.click('route-action'); assert.equal(text(p,'route-score'),'100 分');
  p.click('route-pause'); p.frame(30000);
  assert.equal(p.frames.size,0);
  assert.equal(p.warnings.length,warningCount,'no extra renderer errors come from using the offline map');
});

test('street scenes keep the two primary cup callouts and restore the secondary base label on the lesson', () => {
  const p=page({noGL:false});
  const labels=()=>p.byId('callouts').children.filter(el=>el.tagName==='G' && el.style.display!=='none')
    .map(group=>group.children.at(-1).textContent);
  openRoute(p); p.frame(0);
  assert.ok(labels().includes('Noodle block'));
  assert.ok(labels().includes('Flex space'));
  assert.equal(labels().includes('Cup base'),false,'secondary callout does not cover the street caption');
  p.click('mode-lesson'); p.key('3'); p.frame(100);
  assert.ok(labels().includes('Cup base'),'leaving the street invalidates callout layout even at the same lesson chapter');
  assert.ok(labels().includes('Noodle block'));
  assert.ok(labels().includes('Flex space'));
});

test('graphics loss clears street overlays from the fallback and restores the selected weather without resetting the map',()=>{
  const p=page({noGL:false});
  preview(p,3);p.click('world-rain');p.click('world-sunset');p.frame(0);
  assert.equal(p.byId('street-stage-caption').hidden,false);
  assert.equal(p.byId('street-rain').hidden,false);
  assert.equal(p.byId('game-stage-hint').hidden,false);
  const mapChildren=[...p.byId('street-map').children],reading=text(p,'world-time-value');
  p.byId('scene').emit('webglcontextlost');p.frame(100);
  assert.equal(p.byId('model-error').hidden,false);
  for(const id of ['street-stage-caption','street-rain','game-stage-hint']) assert.equal(p.byId(id).hidden,true,id);
  assert.equal(district(p),'sham-shui-po');
  assert.deepEqual(p.byId('street-map').children,mapChildren);
  // A restored WebGL context starts with fresh GPU state, as in the existing
  // interface/context recovery tests; the old recorder must not be reused.
  const restored=new Graphics();p.byId('scene').getContext=()=>restored;
  p.byId('scene').emit('webglcontextrestored');p.frame(200);
  assert.equal(p.byId('model-error').hidden,true);
  for(const id of ['street-stage-caption','street-rain','game-stage-hint']) assert.equal(p.byId(id).hidden,false,id);
  assert.equal(text(p,'world-time-value'),reading);
  assert.equal(district(p),'sham-shui-po');
  assert.deepEqual(p.byId('street-map').children,mapChildren);
});
