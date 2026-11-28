'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const art=require('../js/ymt-art');
const {openPage}=require('./support/page');

function paint(page,night=false,width=art.WIDTH,height=art.HEIGHT) {
  const c=page.doc.createElement('canvas').getContext('2d');
  art.paint(c,width,height,night);
  assert.equal(c.depth,0,'panorama restores its caller canvas state');
  return c;
}

test('the panorama actually draws five separate roof silhouettes with the central temple largest',()=>{
  const page=openPage({noWebGL:true}),c=paint(page);
  assert.equal(art.buildings.length,5);
  const main=art.buildings.filter(b=>b.main);
  assert.equal(main.length,1);
  assert.equal(art.buildings.indexOf(main[0]),2);
  for (const b of art.buildings) {
    assert.ok(b.x>=0 && b.x+b.width<=art.WIDTH);
    const outlines=c.commands.filter(([op,x,y],i)=>op==='moveTo' && x===b.x+18 && y===b.ridge &&
      c.commands[i+1]?.[0]==='lineTo' && c.commands[i+1][1]===b.x+b.width-18 &&
      c.commands[i+1][2]===b.ridge);
    assert.ok(outlines.length>=1,'each building has a painted roof, not just a metadata entry');
    if (!b.main) {
      assert.ok(main[0].width>b.width,'central hall reads as the largest');
      assert.ok(main[0].ridge<b.ridge,'central roof rises above its neighbours');
    }
  }
  assert.equal(c.texts.filter(text=>text==='天 后 古 廟').length,1);
  assert.deepEqual(page.errors,[]);
});

test('diagrammatic street labels keep north left and south right when facing the temple',()=>{
  const page=openPage({noWebGL:true});
  for (const night of [false,true]) {
    const c=paint(page,night);
    const label=text=>c.commands.find(([op,value])=>op==='fillText' && value===text);
    const north=label('← 眾坊街'),south=label('街市街 →'),temple=label('天 后 古 廟');
    assert.ok(north[2]<temple[2] && temple[2]<south[2]);
    assert.ok(c.texts.includes('Public Square St.'));
    assert.ok(c.texts.includes('Market Street'));
    const foreground=label('上海街  Shanghai Street');
    assert.ok(foreground[3]>temple[3]);
    assert.equal(art.landmarks.wayfindingIsDiagrammatic,true);
  }
});

test('day and night preserve landmark positions and repaint deterministically without stale state',()=>{
  const page=openPage({noWebGL:true});
  const day=paint(page),night=paint(page,true),dayAgain=paint(page);
  const lettering=c=>c.commands.filter(([op])=>op==='fillText');
  assert.deepEqual(lettering(day),lettering(night));
  assert.deepEqual(day.commands,dayAgain.commands);
  assert.deepEqual([...day.colors],[...dayAgain.colors]);
  assert.notDeepEqual([...day.colors],[...night.colors]);
  // Warm window/forecourt light belongs to the evening texture only.
  assert.ok(night.colors.has('#f3d394'));
  assert.ok(!day.colors.has('#f3d394'));
});

test('panorama scales and clips locally before drawing so atlas neighbours remain protected',()=>{
  const page=openPage({noWebGL:true});
  for (const [width,height] of [[1536,448],[768,224],[512,448],[1,1]]) {
    const c=paint(page,false,width,height);
    assert.deepEqual(c.commands.slice(0,4),[
      ['scale',width/1536,height/448],['beginPath'],['rect',0,0,1536,448],['clip']
    ]);
    assert.ok(c.commands.length>1000,'the full composition is drawn at each supported canvas size');
  }
  for (const [width,height] of [[0,448],[-1,448],[1536,NaN],[Infinity,448],[1536,0]]) {
    const c=page.doc.createElement('canvas').getContext('2d');
    assert.throws(()=>art.paint(c,width,height),RangeError);
    assert.equal(c.depth,0); assert.equal(c.commands.length,0);
  }
});

test('the local atlas paints both new panoramas without moving the existing three window slices',()=>{
  const page=openPage({noWebGL:true}),atlas=page.context.PocketPlaces.art;
  const canvas=atlas.makeAtlas();
  assert.equal(canvas.width,2048); assert.equal(canvas.height,2048);
  assert.deepEqual(Array.from(atlas.blocks.street),[10,805,1536,448]);
  assert.deepEqual(Array.from(atlas.blocks.streetNight),[10,1270,1536,448]);
  for (let i=0;i<3;i++) {
    assert.deepEqual(Array.from(atlas.regions['window'+i]),[
      (10+i*512+.5)/2048,(805+.5)/2048,(10+(i+1)*512-.5)/2048,(805+448-.5)/2048
    ]);
  }
  for (const text of ['天 后 古 廟','← 眾坊街','街市街 →','上海街  Shanghai Street']) {
    assert.equal(canvas.paper.texts.filter(value=>value===text).length,2,text+' appears in both lighting states');
  }
  assert.equal(canvas.paper.depth,0);
  assert.deepEqual(page.errors,[]);
});
