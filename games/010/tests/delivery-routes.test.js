'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {openPage}=require('./support/page');
const run=require('../js/delivery'), M=require('../js/math');
const district=require('../js/district-model'), osm=require('../data/yau-ma-tei-osm.json');
const market=run.routes.market;
const phase=p=>p.$('delivery-room').dataset.phase;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
function route(p,id) { const menu=p.$('run-route'); menu.value=id; menu.emit('change'); }
function until(p,condition) {
  for (let i=0;i<1200;i++) { if (condition()) return; p.win.tick(50); }
  assert.fail('Timed out on '+phase(p));
}
function land(p,result) {
  until(p,()=>Number(p.$('run-distance').textContent)<=Number(p.$('run-brakedist').textContent));
  assert.equal(phase(p),'riding'); p.$('run-action').click();
  assert.equal(phase(p),'braking'); until(p,()=>phase(p)!=='braking');
  assert.equal(phase(p),result);
}
function sign(p,index,wrongFirst=false) {
  const fork=market.junctions[index], buttons=p.$('run-choices').children;
  assert.equal(phase(p),'junction'); assert.equal(p.win.frames.size,0);
  assert.equal(p.$('run-junction').hidden,false); assert.ok(p.$('run-action').hidden);
  assert.equal(buttons.filter(b=>!b.hidden).length,fork.options.length);
  fork.options.forEach((o,i)=>{
    assert.ok(!p.$('run-sign-'+i).hidden);
    assert.equal(buttons[i].children[1].textContent,o.road.name+' · '+o.heading);
  });
  const before=p.$('run-score').textContent;
  if (wrongFirst) {
    const wrong=buttons[fork.options.findIndex(o=>!o.onRoute)]; wrong.click();
    assert.equal(phase(p),'junction'); assert.ok(wrong.disabled);
    assert.match(p.$('run-help-en').textContent,/Try another exit/);
    wrong.click(); assert.equal(p.$('run-score').textContent,before);
  }
  buttons[fork.options.findIndex(o=>o.onRoute)].click();
  assert.equal(phase(p),'riding'); assert.equal(p.$('run-score').textContent,before,'tips are paid at handoff');
  assert.ok(p.$('run-junction').hidden); assert.equal(p.doc.activeElement,p.$('run-action'));
}

test('the market card and its lettered exits follow shared OSM nodes around the garden',()=>{
  const ways=new Map(osm.ways.map(w=>[w.id,w]));
  assert.equal(market.path[0].id,33004487);
  assert.deepEqual(market.stops.map(s=>s.place.id),['public-temple','public-shanghai','market-temple']);
  for (const [i,p] of market.path.entries()) {
    if (!i) continue;
    const ids=ways.get(p.wayId).nodeIds, a=ids.indexOf(market.path[i-1].id), b=ids.indexOf(p.id);
    assert.ok(a>=0 && b>=0); assert.equal(Math.abs(a-b),1);
  }
  for (const fork of market.junctions) {
    for (const exit of fork.options) {
      const way=ways.get(exit.road.id);
      assert.ok(way.nodeIds.includes(fork.point.id) && way.nodeIds.includes(exit.to));
      assert.deepEqual(exit.points[0],[fork.point.x,fork.point.z]);
    }
    const right=fork.options.filter(o=>o.onRoute);
    assert.equal(right.length,1);
    const ahead=market.sample(fork.point.metres+22), end=right[0].points.at(-1);
    assert.equal(right[0].road.id,ahead.road.id); near(end[0],ahead.x); near(end[1],ahead.z);
  }
  assert.equal(run.maxScore(run.routes.outbound),750); assert.equal(run.maxScore(market),900);
});

test('the fallback runs the market card through retries at signs, an automatic turn-in, receipts and separate bests',()=>{
  const p=openPage({noWebGL:true}), action=p.$('run-action');
  route(p,'market'); assert.equal(p.$('run-stop').textContent,market.stops[0].place.chinese);
  assert.equal(p.$('run-length').textContent,Math.round(market.stops[2].metres)+' m');
  const paints=()=>p.$('run-plan').paper.commands.filter(([op])=>op==='clearRect').length;
  const ready=paints(); action.click(); assert.equal(paints(),ready+1,'overview is replaced by leg ink');
  p.win.tick(); p.win.tick(50); assert.equal(paints(),ready+1,'ordinary bike motion reuses the plan');
  assert.ok(p.$('run-route').disabled); route(p,'outbound'); assert.equal(p.$('run-route').value,'market');
  land(p,'delivered'); action.click(); sign(p,0,true);
  land(p,'delivered'); action.click(); sign(p,1);
  action.click(); assert.equal(phase(p),'riding','a sign approach is not a handoff');
  until(p,()=>phase(p)==='turn-in'); p.$('run-pause').click();
  assert.equal(phase(p),'paused'); const parked=p.$('run-rider').style.left;
  p.win.tick(60000); action.click(); p.win.tick(60000); assert.equal(p.$('run-rider').style.left,parked);
  until(p,()=>phase(p)==='junction'); sign(p,2); land(p,'complete');
  assert.ok(p.$('run-receipt').children[2].children[0].textContent.includes('路牌 +100'));
  const score=Number(p.$('run-score').textContent);
  assert.ok(score>750 && score<=850,'two first-choice signs, one retried sign');
  assert.equal(p.$('run-best').textContent,'最佳 '+score); assert.equal(p.$('earned-badges').children.length,1);
  const q=openPage({noWebGL:true,storage:p.win.localStorage});
  assert.equal(q.$('run-best').textContent,'最佳 —'); route(q,'market');
  assert.equal(q.$('run-best').textContent,'最佳 '+score); q.$('run-express').click();
  assert.equal(q.$('run-best').textContent,'最佳 —'); assert.equal(q.$('run-route').value,'market');
  action.click(); assert.equal(phase(p),'riding'); assert.equal(p.$('run-number').textContent,'01 / 03');
  assert.equal(p.$('run-stop').textContent,market.stops[0].place.chinese); assert.equal(p.$('run-score').textContent,'0');
  assert.deepEqual(p.errors,[]);
});

test('market pins, rider and sign camera use the selected path, including across graphics loss',()=>{
  const p=openPage({reduced:true}), canvas=p.$('run-canvas'), gl=canvas.gl;
  const uploads=gl.uploads.length; route(p,'market');
  const start=market.sample(0), pose=gl.program.uniforms.u_riderPose;
  near(start.x,pose[0]); near(start.z,pose[1]); near(start.yaw,pose[2]);
  function marker(id,point,matrix) {
    const pixel=M.project(point,matrix,100,100), el=p.$(id);
    assert.ok(!el.hidden); near(parseFloat(el.style.left),pixel.x); near(parseFloat(el.style.top),pixel.y);
  }
  market.stops.forEach(({point:{x,z}},i)=>marker('run-pin-'+i,[x,.5,z],gl.program.uniforms.u_camera));
  p.$('run-action').click(); land(p,'delivered'); p.$('run-action').click();
  const fork=market.junctions[0], matrix=district.junctionCamera(p.doc.rect.width,p.doc.rect.height,fork);
  assert.deepEqual(gl.program.uniforms.u_camera,Array.from(matrix));
  assert.equal(p.$('run-north').style.transform,'rotate(0deg)');
  for (const [i,exit] of fork.options.entries()) {
    const [x,z]=exit.points.at(-1); marker('run-sign-'+i,[x,.28,z],matrix);
  }
  assert.equal(gl.uploads.length,uploads,'no geometry upload when changing card, leg or sign');
  assert.ok(canvas.emit('webglcontextlost').defaultPrevented); sign(p,0);
  canvas.gl=null; canvas.emit('webglcontextrestored'); assert.ok(!canvas.hidden);
  const restored=canvas.gl.program.uniforms.u_riderPose;
  near(restored[0],fork.point.x); near(restored[1],fork.point.z);
  assert.ok(p.$('run-sign-0').hidden); assert.equal(phase(p),'riding'); assert.deepEqual(p.errors,[]);
});
