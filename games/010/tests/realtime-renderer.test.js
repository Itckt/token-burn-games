'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {RecordingGL}=require('./support/graphics');
const renderer=require('../js/renderer'), world=require('../js/world'), sim=require('../js/simulation');
const near=(actual,expected,tolerance=1e-7)=>assert.ok(Math.abs(actual-expected)<=tolerance,actual+' vs '+expected);

function fixture(options={},rendererOptions={}) {
  const document={canvases:[],createElement(tag) {
    assert.equal(tag,'canvas');
    const context={draws:[],clearRect(){},drawImage(...args){this.draws.push(args);}};
    const canvas={width:300,height:150,ownerDocument:document,getContext(type) {
      assert.equal(type,'2d'); return context;
    },context};
    document.canvases.push(canvas); return canvas;
  }};
  const atlas=document.createElement('canvas'); atlas.width=atlas.height=2048;
  const canvas={width:640,height:400}, gl=new RecordingGL(canvas,options), textureUploads=[];
  const upload=gl.texImage2D.bind(gl), mipmap=gl.generateMipmap.bind(gl), pixelStore=gl.pixelStorei.bind(gl);
  const unpack=new Map(); let mipmaps=0;
  gl.texImage2D=(...args)=>{
    upload(...args);
    if (args.length===6) textureUploads.push({texture:gl.textures.get(gl.unit),source:args[5]});
  };
  gl.generateMipmap=(...args)=>{ mipmaps++; mipmap(...args); };
  gl.pixelStorei=(key,value)=>{ unpack.set(key,value); pixelStore(key,value); };
  const scene=world.makeScene(), engine=renderer.createRenderer(gl,scene,atlas,rendererOptions);
  const surface=gl.resources.find(resource=>resource.kind==='program' && resource.name==='surface');
  const camera=sim.camera(sim.createView(false),canvas.width,canvas.height);
  return {gl,engine,atlas,document,surface,camera,textureUploads,unpack,mipmaps:()=>mipmaps};
}

test('an optional initial solar direction bakes once, and legacy renderer instances keep their original light',()=>{
  const originalMatrix=Array.from(renderer.lightMatrix);
  const legacy=fixture(), custom=fixture({}, {sun:[0,2,0]});
  assert.equal(legacy.gl.draws.length,1); assert.equal(custom.gl.draws.length,1);
  assert.equal(legacy.gl.draws[0].name,'shadow'); assert.equal(custom.gl.draws[0].name,'shadow');
  assert.deepEqual(legacy.surface.uniforms.u_light,originalMatrix);
  assert.deepEqual(custom.surface.uniforms.u_sun,[0,1,0]);
  assert.notDeepEqual(custom.surface.uniforms.u_light,originalMatrix);
  const legacySun=[...legacy.surface.uniforms.u_sun];
  custom.engine.setSun([3,2,-1]);
  assert.deepEqual(legacy.surface.uniforms.u_sun,legacySun);
  assert.deepEqual(legacy.surface.uniforms.u_light,originalMatrix);
  assert.deepEqual(Array.from(renderer.lightMatrix),originalMatrix);
  legacy.engine.dispose(); custom.engine.dispose();
});

test('changing the sun reuses its shadow target and restores drawing state after previous rendering and picking',()=>{
  const p=fixture({pickId:7}), {gl,engine}=p;
  engine.draw(p.camera,0); assert.equal(engine.pick(p.camera,120,80),7);
  const shadow=gl.draws[0].target, print=p.textureUploads[0].texture;
  const resources=gl.resources.length, staticUploads=gl.uploads.filter(upload=>upload.static).length;
  const shadows=()=>gl.draws.filter(draw=>draw.name==='shadow');
  // A re-bake must establish all its own state, rather than rely on the last pass.
  gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  gl.enable(gl.CULL_FACE); gl.enable(gl.DITHER); gl.viewport(-10,-20,1,1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,shadow.color);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,print);
  assert.equal(engine.setSun([2,4,-3]),true);
  assert.equal(shadows().length,2); assert.equal(shadows()[1].target,shadow);
  assert.equal(shadows()[1].blend,false); assert.equal(shadows()[1].depthWrite,true);
  assert.deepEqual(shadows()[1].matrix,p.surface.uniforms.u_light);
  assert.equal(gl.resources.length,resources);
  assert.equal(gl.uploads.filter(upload=>upload.static).length,staticUploads);
  assert.equal(gl.fbo,null); assert.deepEqual(gl.viewportBox,[0,0,640,400]);
  assert.equal(gl.depthWrite,true); assert.ok(gl.enabled.has(gl.DEPTH_TEST));
  for (const flag of [gl.BLEND,gl.CULL_FACE,gl.DITHER]) assert.ok(!gl.enabled.has(flag));
  assert.equal(gl.unit,0); assert.equal(gl.textures.get(0),print); assert.equal(gl.textures.get(1),shadow.color);
  near(Math.hypot(...p.surface.uniforms.u_sun),1);
  assert.equal(engine.setSun([20,40,-30]),false,'proportional vectors are the same direction');
  for (const direction of [null,[],[0,0,0],[1,0],[NaN,1,0],[Infinity,1,0],['1',0,0]]) {
    assert.equal(engine.setSun(direction),false);
  }
  assert.equal(shadows().length,2);
  engine.draw(p.camera,1); assert.equal(engine.pick(p.camera,120,80),7);
  assert.equal(gl.resources.length,resources); assert.equal(shadows().length,2);
  engine.dispose(); assert.ok(gl.resources.every(resource=>resource.deleted));
  assert.equal(engine.setSun([1,1,0]),false); assert.equal(engine.updateAtlas(p.atlas),false);
});

test('twilight tracks the real sun while retaining the last usable daytime shadow map',()=>{
  const day=[2,4,-3], dusk=[1,-.02,2], nextDay=[3,4,-1], laterDay=[4,2,-1];
  const p=fixture({pickId:7},{sun:day}), {gl,engine}=p;
  const normalize=vector=>vector.map(value=>value/Math.hypot(...vector));
  const assertSun=direction=>normalize(direction).forEach((value,i)=>near(p.surface.uniforms.u_sun[i],value));
  const shadows=()=>gl.draws.filter(draw=>draw.name==='shadow');
  const initialMatrix=[...p.surface.uniforms.u_light], target=shadows()[0].target;
  const resources=gl.resources.length, staticUploads=gl.uploads.filter(upload=>upload.static).length;
  engine.draw(p.camera,0); engine.pick(p.camera,120,80);
  assert.equal(engine.setSun(dusk,false),true); assertSun(dusk);
  assert.equal(shadows().length,1); assert.deepEqual(p.surface.uniforms.u_light,initialMatrix);
  assert.equal(engine.setSun(dusk,false),false);
  assert.equal(engine.setSun(day,true),true); assertSun(day);
  assert.equal(shadows().length,1,'returning to the already baked day reuses its shadow');
  assert.deepEqual(p.surface.uniforms.u_light,initialMatrix);
  assert.equal(engine.setSun(nextDay,true),true); assertSun(nextDay);
  assert.equal(shadows().length,2); assert.equal(shadows()[1].target,target);
  assert.notDeepEqual(p.surface.uniforms.u_light,initialMatrix);
  const nextMatrix=[...p.surface.uniforms.u_light];
  assert.equal(engine.setSun(laterDay,false),true); assertSun(laterDay);
  assert.equal(shadows().length,2); assert.deepEqual(p.surface.uniforms.u_light,nextMatrix);
  assert.equal(engine.setSun(laterDay,true),true,'an unchanged live sun still needs its first shadow bake');
  assert.equal(shadows().length,3); assert.equal(shadows()[2].target,target);
  assertSun(laterDay); assert.notDeepEqual(p.surface.uniforms.u_light,nextMatrix);
  assert.equal(engine.setSun(laterDay,true),false); assert.equal(shadows().length,3);
  assert.equal(gl.resources.length,resources);
  assert.equal(gl.uploads.filter(upload=>upload.static).length,staticUploads);
  engine.dispose();
});

test('clock atlas refreshes update the original print texture and mipmaps without geometry uploads or another shadow bake',()=>{
  const p=fixture({maxTexture:1024}), {gl,engine}=p;
  const print=p.textureUploads[0].texture, resampled=p.textureUploads[0].source;
  assert.equal(print.width,1024); assert.notEqual(resampled,p.atlas);
  const resources=gl.resources.length, uploads=gl.uploads.length, canvases=p.document.canvases.length;
  engine.draw(p.camera,0);
  const afterDraw=gl.uploads.length;
  for (let i=0;i<3;i++) {
    assert.equal(engine.updateAtlas(p.atlas),true);
    assert.equal(p.textureUploads.at(-1).texture,print);
    assert.equal(p.textureUploads.at(-1).source,resampled);
    assert.equal(resampled.context.draws.at(-1)[0],p.atlas);
  }
  assert.equal(p.mipmaps(),4); assert.equal(p.document.canvases.length,canvases);
  assert.equal(gl.uploads.length,afterDraw); assert.equal(afterDraw,uploads+1,'only the normal steam frame upload occurs');
  assert.equal(gl.resources.length,resources); assert.equal(gl.draws.filter(draw=>draw.name==='shadow').length,1);
  assert.equal(p.unpack.get(gl.UNPACK_FLIP_Y_WEBGL),false);
  assert.equal(p.unpack.get(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),false);
  assert.equal(gl.unit,0); assert.equal(gl.textures.get(0),print);
  assert.deepEqual(gl.viewportBox,[0,0,640,400]);
  for (const invalid of [null,{width:0,height:20,getContext(){}},{width:20,height:NaN,getContext(){}}]) {
    assert.equal(engine.updateAtlas(invalid),false);
  }
  assert.equal(p.mipmaps(),4); engine.draw(p.camera,1); engine.dispose();
});

test('atlas refreshes respect both texture dimensions and WebGL 1 power-of-two mipmaps on small devices',()=>{
  const p=fixture({maxTexture:600}), {gl,engine}=p;
  const print=p.textureUploads[0].texture, resources=gl.resources.length;
  assert.equal(print.width,512); assert.equal(print.height,512);
  const tall=p.document.createElement('canvas'); tall.width=1024; tall.height=4096;
  assert.equal(engine.updateAtlas(tall),true);
  assert.equal(p.textureUploads.at(-1).texture,print);
  assert.ok(print.width<=600 && print.height<=600);
  assert.equal(print.width & (print.width-1),0); assert.equal(print.height & (print.height-1),0);
  assert.equal(p.textureUploads.at(-1).source.context.draws.at(-1)[0],tall);
  assert.equal(gl.resources.length,resources); assert.equal(gl.draws.filter(draw=>draw.name==='shadow').length,1);
  assert.equal(engine.setSun(new Float64Array([1e308,1e308,0])),true);
  near(p.surface.uniforms.u_sun[0],Math.SQRT1_2); near(p.surface.uniforms.u_sun[1],Math.SQRT1_2);
  assert.equal(engine.setSun([1e-300,1e-300,0]),false);
  engine.draw(p.camera,0); engine.dispose();
});
