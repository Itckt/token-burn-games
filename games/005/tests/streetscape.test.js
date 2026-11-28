'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../js/math.js'),G=require('../js/meshes.js'),S=require('../js/streetscape.js');
const H=require('../js/hk-geography.js');
const {createPage}=require('./support/page.cjs');

function polygonArea(points) {
  return Math.abs(points.reduce((sum,p,i)=>{ const q=points[(i+1)%points.length]; return sum+p[0]*q[1]-p[1]*q[0]; },0)/2);
}

test('five original streetscapes have finite indexed geometry, distinct silhouettes and a small render budget',()=>{
  const {sky,counter,districts}=S.build(H.landmarks);
  assert.equal(districts.length,5);
  for(const mesh of [sky,counter,...districts]) {
    const count=mesh.vertices.length/G.STRIDE;
    assert.ok(count>0 && count<=65536);
    assert.ok(mesh.vertices.every(Number.isFinite));
    assert.ok(mesh.indices.every(i=>i>=0 && i<count));
    assert.ok(mesh.indices.length/3<4000,'districts must stay inexpensive on a phone');
    for(let i=0;i<mesh.vertices.length;i+=G.STRIDE) {
      assert.ok(Math.abs(Math.hypot(...mesh.vertices.slice(i+3,i+6))-1)<1e-5);
    }
    for(let i=0;i<mesh.indices.length;i+=3) {
      const points=[0,1,2].map(k=>Array.from(mesh.vertices.slice(mesh.indices[i+k]*G.STRIDE,mesh.indices[i+k]*G.STRIDE+3)));
      assert.ok(Math.hypot(...M.cross(M.sub(points[1],points[0]),M.sub(points[2],points[0])))>1e-10);
    }
  }
  for(let i=0;i<districts.length;i++) for(let j=i+1;j<districts.length;j++) {
    assert.notDeepEqual(districts[i].vertices,districts[j].vertices);
  }
  assert.deepEqual(S.build(H.landmarks).districts[3].vertices,districts[3].vertices,'background randomness must not move landmarks');
});

test('concave source outlines keep their courtyards open and preserve area through triangulation',()=>{
  // An independent H outline has two open notches. A triangle fan would fill
  // those notches even though its boundary could still appear H-shaped.
  const h=[[-3,-3],[-1,-3],[-1,-1],[1,-1],[1,-3],[3,-3],[3,3],[1,3],[1,1],[-1,1],[-1,3],[-3,3]];
  const triangles=S.triangulate(h);
  assert.equal(triangles.length,h.length-2);
  let covered=0;
  for(const indices of triangles) {
    const points=indices.map(i=>h[i]); covered+=polygonArea(points);
    const centre=[0,1].map(k=>points.reduce((sum,p)=>sum+p[k],0)/3);
    assert.ok(!(Math.abs(centre[0])<1 && Math.abs(centre[1])>1),'a roof triangle must not bridge an open H courtyard');
  }
  assert.ok(Math.abs(covered-polygonArea(h))<1e-9);
  const survey={outline:[[114.163,22.333],[114.164,22.333],[114.164,22.334],[114.163,22.334],[114.163,22.333]]};
  const plan=S.sourcePlan(survey,4),span=[0,1].map(k=>Math.max(...plan.map(p=>p[k]))-Math.min(...plan.map(p=>p[k])));
  assert.equal(plan.length,4); assert.ok(Math.abs(Math.max(...span)-4)<1e-10);
  assert.equal(S.sourcePlan({outline:[]},4),null);
  for(const id of ['lui-seng-chun','mei-ho-house']) {
    const measured=S.sourcePlan(H.landmarks.find(item=>item.id===id),4);
    assert.ok(measured.length>8,'use the offline source outline, not a rectangular replacement');
    const area=S.triangulate(measured).reduce((sum,ids)=>sum+polygonArea(ids.map(i=>measured[i])),0);
    assert.ok(Math.abs(area-polygonArea(measured))<1e-8,id+' must preserve the official plan area');
  }
});

test('all ground and road faces are drawn before architecture so large triangles cannot overpaint buildings',()=>{
  for(const mesh of S.build(H.landmarks).districts) {
    const {groundIndexCount,groundVertexCount}=mesh;
    assert.ok(groundIndexCount>0 && groundIndexCount%3===0 && groundVertexCount>0);
    const ground=mesh.indices.subarray(0,groundIndexCount),architecture=mesh.indices.subarray(groundIndexCount);
    assert.ok(ground.every(i=>i<groundVertexCount),'the background prefix must contain only ground geometry');
    assert.ok(architecture.length>0 && architecture.every(i=>i>=groundVertexCount),
      'no road triangle may draw after a shop, flower, tree or landmark');
    for(const vertex of ground) {
      assert.ok(mesh.vertices[vertex*G.STRIDE+1]<=0.050001,'the reserved prefix must be the real low-lying ground');
    }
  }
});

test('source plans alter only the two building models and never extrude the Sam Tung Uk protected site',()=>{
  const outline=[[114.163,22.333],[114.164,22.333],[114.164,22.334],[114.163,22.334],[114.163,22.333]];
  const plain=S.build(),sourced=S.build([
    {id:'lui-seng-chun',outline},{id:'mei-ho-house',outline},{id:'sam-tung-uk',outline}
  ]);
  assert.notDeepEqual(sourced.districts[2].vertices,plain.districts[2].vertices);
  assert.notDeepEqual(sourced.districts[3].vertices,plain.districts[3].vertices);
  assert.deepEqual(sourced.districts[4].vertices,plain.districts[4].vertices);
  assert.equal(S.landmarks[2].storeys,4); assert.equal(S.landmarks[3].storeys,6);
  assert.equal(S.landmarks[4].year,1786); assert.equal(S.landmarks[4].halls,3); assert.equal(S.landmarks[4].dwellings,4);
});

test('street settings clamp malformed inputs and the fixed camera stays finite across phone and desktop sizes',()=>{
  assert.deepEqual(S.normalize(null),{districtIndex:0,daylight:1,warmth:0,rain:0});
  assert.deepEqual(S.normalize({districtIndex:99,daylight:-3,warmth:2,rain:NaN}),{districtIndex:4,daylight:0,warmth:1,rain:0});
  assert.equal(S.normalize({districtIndex:1.2}).districtIndex,0);
  for(const [width,height]of [[260,250],[320,327],[800,440],[1200,600]]) {
    const camera=S.camera(width,height);
    assert.ok(camera.viewProjection.every(Number.isFinite));
    for(const point of [[-4.5,1,0],[4.5,1,0],[0,3,0]]) {
      const [x,y,z]=M.project(camera.viewProjection,point,width,height);
      assert.ok(x>0 && x<width && y>0 && y<height && z>-1 && z<1);
    }
  }
});

test('optional street rendering reuses every buffer, adds three depth-free draws and restores the exact cup camera',()=>{
  const p=createPage({rendererOnly:true}),canvas=p.byId('scene'),gl=p.gl;
  const renderer=new p.context.CupRenderer(canvas),L=p.context.CupLesson;
  const scene=L.scene(0),view={yaw:scene.yaw,pitch:scene.pitch,zoom:1};
  renderer.render(view,scene,false,0);
  const baseline=gl.draws.length,initialUploads=gl.uploads;
  const cupVP=gl.uniforms.uVP.slice(),cupEye=gl.uniforms.uEye.slice();
  assert.ok(!renderer.streetReady,'lesson alone must not build or upload streets');
  let uploads;
  for(let districtIndex=0;districtIndex<5;districtIndex++) {
    const street={districtIndex,daylight:districtIndex/4,warmth:0.2,rain:0.75};
    renderer.render(view,{...scene,street},false,0);
    if(districtIndex===0) {
      uploads=gl.uploads;
      assert.equal(uploads-initialUploads,14,'seven static meshes need two buffers each');
    }
    assert.equal(gl.uploads,uploads); assert.equal(gl.textureUploads,1);
    assert.equal(gl.draws.length,baseline+3);
    assert.deepEqual(gl.draws.slice(0,3).map(draw=>draw.uniforms.uMaterial),[10,11,12]);
    assert.ok(gl.draws.slice(0,3).every(draw=>!draw.depthWrite));
    assert.equal(gl.draws[1].indices,renderer.buffers['streetDistrict'+districtIndex].i);
    assert.ok(gl.draws[1].count/3<4000);
    const cup=gl.draws.find(draw=>draw.indices===renderer.buffers.noodles.i);
    assert.deepEqual(cup.uniforms.uVP,cupVP); assert.deepEqual(cup.uniforms.uEye,cupEye);
    assert.equal(cup.uniforms.uStreetDay,street.daylight); assert.equal(cup.uniforms.uStreetRain,0.75);
    assert.ok(cup.depthWrite && gl.enabled.has(gl.DEPTH_TEST) && gl.depthWrite);
  }
  const backgroundVP=gl.draws[1].uniforms.uVP;
  renderer.render({...view,yaw:Math.PI},{...scene,street:{districtIndex:3,daylight:0,rain:1}},false,0);
  assert.deepEqual(gl.draws[1].uniforms.uVP,backgroundVP,'cup orbit must not rotate the separate street background');
  assert.notDeepEqual(gl.draws.find(draw=>draw.indices===renderer.buffers.noodles.i).uniforms.uVP,backgroundVP);
  renderer.render(view,scene,false,0);
  assert.equal(gl.draws.length,baseline); assert.equal(gl.uniforms.uStreetMode,0);
  assert.equal(gl.uniforms.uStreetDay,1); assert.equal(gl.uniforms.uStreetRain,0);
  assert.equal(gl.uploads,uploads);
});
