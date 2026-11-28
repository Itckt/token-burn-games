'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Planner,lengthFrom}=require('../src/navigation.js');
const {Directions}=require('../src/walks.js');
const {canStand,canWalk}=require('../src/collision.js');
const {makeState,move}=require('../src/simulation.js');
const world=require('../src/harbour-world.js').create();

function clearRoute(from,points,destination) {
  assert.ok(points && points.length,'a continuous walking route exists');
  assert.deepEqual(points.at(-1),destination,'the exact observation point is retained');
  for(const point of points) {
    assert.ok(canStand(...point,world));
    assert.ok(canWalk(...from,...point,world),'clear swept leg '+from+' → '+point);
    from=point;
  }
}

test('all harbour viewpoints and observation posts connect on a compact metre-based grid',()=>{
  assert.equal(world.navSpacing,3);
  const anchors=world.places.flatMap(place=>[place.view.slice(0,2),place.stamp.at]);
  const planner=new Planner(world);
  for(const from of anchors) {
    assert.ok(canStand(...from,world));
    for(const to of anchors) {
      const points=planner.find(from,to);
      clearRoute(from,points,to);
      const direct=Math.hypot(to[0]-from[0],to[1]-from[1]),metres=lengthFrom(from,points);
      assert.ok(metres>=direct-1e-8 && metres<720,'world-metre route length stays plausible for the promenade');
      if(direct>20) assert.ok(metres<direct*1.5,'coarse routing does not produce a large unnecessary detour');
    }
  }
  const b=world.bounds,oneMetreCells=Math.ceil(b.east-b.west)*Math.ceil(b.south-b.north);
  assert.ok(planner.grid && planner.grid.free.length<oneMetreCells/8,
    'three-metre spacing avoids allocating the original full-size lattice');
  assert.ok(planner.grid.free.length<32000);
  assert.equal(planner.grid.free.length,planner.grid.edges.length);
});

test('harbour guided walks preview every stop and can be followed with the real collision movement',()=>{
  const directions=new Directions(world),origin=world.places[0].view.slice(0,2);
  for(const walk of world.walks) {
    directions.clear();
    const last=world.places.find(place=>place.id===walk.stops.at(-1).id).view.slice(0,2);
    clearRoute(origin,directions.preview(origin,walk),last);
    const state=makeState([...origin,0,0]);
    assert.ok(directions.toStop(origin,walk,0));
    for(const [index,stop] of walk.stops.entries()) {
      const place=world.places.find(item=>item.id===stop.id),destination=place.view.slice(0,2);
      clearRoute([state.x,state.z],directions.leg.points,destination);
      for(const [x,z] of directions.leg.points) {
        move(state,x-state.x,z-state.z,world);
        assert.ok(Math.hypot(state.x-x,state.z-z)<1e-6,'the movement sweep reaches each clear route corner');
      }
      assert.equal(directions.update([state.x,state.z],null),'stop');
      assert.equal(directions.index,index);assert.equal(directions.arrived,true);
      assert.ok(directions.advance([state.x,state.z]));
    }
    assert.equal(directions.leg,null);
  }
});
