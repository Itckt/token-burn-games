'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('../js/hk-weather.js');
const game=require('../js/last-orders.js');
const {createPage}=require('./support/page.cjs');

const degrees=180/Math.PI;
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);

test('the fixed HKT dates put sunset south of west in November and north of west in June',()=>{
  for (const [key,minBearing,maxBearing,minNoon,maxNoon] of [
    ['autumn',245,250,45,48],['summer',293,298,88,90]
  ]) {
    const c=W.climates[key];
    const at=minute=>W.streetSun(W.state(key,minute),[0,-1]); // east +x, north -z
    const noon=at(c.transit);
    close(noon[0],0);
    const altitude=Math.asin(noon[1])*degrees;
    assert.ok(altitude>minNoon && altitude<maxNoon);
    assert.ok(at(c.transit-60)[0]>0 && at(c.transit+60)[0]<0);
    const [x,up,z]=at(c.sunset), bearing=(Math.atan2(x,-z)*degrees+360)%360;
    assert.ok(bearing>minBearing && bearing<maxBearing);
    close(Math.asin(up)*degrees,-0.833,0.2); // almanac times are rounded to minutes
    assert.ok(at(c.sunset+30)[1]<up);
    for(let t=W.minMinutes;t<=W.maxMinutes;t+=15) close(Math.hypot(...at(t)),1);
  }
  assert.throws(()=>W.streetSun(W.state(),[0,0]),RangeError);
});

test('the lighting on each delivery uses the same east and north as its projected road coordinates',()=>{
  for(const c of game.courses) {
    const [lon,lat]=c.landmark.coord, origin=c.local([lon,lat]);
    function unitAxis(point) {
      const delta=c.local(point).map((v,k)=>v-origin[k]);
      return delta.map(v=>v/Math.hypot(...delta));
    }
    const east=unitAxis([lon+0.0001,lat]), north=unitAxis([lon,lat+0.0001]);
    const [x,up,z]=c.sun, reference=W.streetSun(c.lighting);
    close(Math.hypot(x,up,z),1);
    close(x*east[0]+z*east[1],reference[0]);
    close(x*north[0]+z*north[1],-reference[2]);
    close(up,reference[1]);
  }
});

test('classic scripts give every street draw its course light without extra meshes or draws',()=>{
  const p=createPage({rendererOnly:true}),canvas=p.byId('van-view');
  Object.assign(canvas,{clientWidth:640,clientHeight:340});
  const renderer=new p.context.VanRenderer(canvas);
  for(const [index,c] of game.courses.entries()) {
    const run=game.depart({...game.newShift(),delivered:index});
    renderer.render(run,false);
    const uploads=p.gl.uploads, textures=p.gl.textureUploads;
    renderer.render(game.advance(run,0.5),false);
    assert.equal(p.gl.draws.length,4);
    for (const call of p.gl.draws) assert.deepEqual(call.uniforms.uSun,c.sun);
    assert.equal(p.gl.uploads,uploads);assert.equal(p.gl.textureUploads,textures);
  }
});

test('a stopped miss coaches the next tap in seconds at the selected pace; a drive-through has no previous tap',()=>{
  for (const [pace,secondsOff,direction] of [['regular',-1.5,'later'],['easy',1.5,'earlier']]) {
    const p=createPage({noGL:true,no2D:true,reduced:true});
    Object.assign(p.byId('van-view'),{clientWidth:640,clientHeight:340});
    p.resize(800,440);
    const feedback=()=>p.byId('shift-feedback').textContent;
    let ms=0;p.context.performance={now:()=>ms};
    p.click('shift-'+pace);p.click('shift-action');
    const s=game.settings(0,pace), centreTime=(s.target-s.speed**2/(2*s.brake))/s.speed;
    ms=1000*(centreTime+secondsOff);
    p.key(' ',{target:p.byId('shift-action')});
    ms+=1000*(s.speed/s.brake+0.1);p.frame(ms);
    const tip='1.5 s '+direction;
    assert.ok(feedback().includes(tip),feedback());
    p.click('shift-action');assert.ok(feedback().includes(tip));
    ms+=1000*centreTime;p.frame(ms);
    assert.match(feedback(),/Brake now/,'the immediate bay cue takes priority over retry advice');
    ms+=60000;p.frame(ms);
    assert.match(feedback(),/Drove through/);
    p.click('shift-action');assert.ok(!feedback().includes('last tap'));
  }
});
