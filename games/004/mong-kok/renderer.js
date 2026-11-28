(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('../js/math.js'),require('./map.js'),require('./models.js'),require('../js/real-conditions.js'));
  else root.MongKokRenderer = factory(root.HarbourMath,root.MongKokMap,root.MongKokModels,root.HarbourRealConditions);
})(globalThis, function (M, MapData, Models, Conditions) {
  'use strict';
  const skyVertex = `
    attribute vec2 aPosition;
    varying vec2 vScreen;
    void main() { vScreen=aPosition; gl_Position=vec4(aPosition,0.,1.); }`;
  const skyFragment = `
    precision highp float;
    varying vec2 vScreen;
    uniform vec3 uForward, uRight, uUp, uSun;
    uniform vec2 uLens;
    uniform float uDay;
    void main() {
      vec3 ray=normalize(uForward+uRight*vScreen.x*uLens.x+uUp*vScreen.y*uLens.y);
      float h=max(0.,ray.y), dawn=smoothstep(-.12,.055,uSun.y);
      vec3 top=mix(vec3(.055,.103,.18),vec3(.22,.42,.55),dawn);
      vec3 rim=mix(vec3(.27,.34,.43),vec3(.84,.65,.57),dawn);
      vec3 col=mix(rim,top,smoothstep(-.065,.70,h));
      float towards=max(0.,dot(ray,uSun));
      col+=vec3(.52,.24,.095)*pow(towards,18.)*dawn;
      col+=vec3(.82,.68,.41)*(1.-smoothstep(.0041,.0058,length(ray-uSun)))*dawn;
      float ridge=.043+.022*sin(ray.x*14.+ray.z*5.)+.014*sin(ray.z*31.-ray.x*8.);
      col=mix(col,mix(vec3(.18,.26,.32),vec3(.40,.49,.51),uDay),1.-smoothstep(ridge-.002,ridge+.002,ray.y));
      gl_FragColor=vec4(col,1.);
    }`;
  const surfaceVertex = `
    attribute vec3 aPosition, aNormal, aColor;
    attribute vec2 aUv;
    attribute float aTile;
    uniform mat4 uProjection;
    uniform vec4 uModel;
    varying vec3 vPosition, vNormal, vColor;
    varying vec2 vUv;
    varying float vTile, vDistance;
    void main() {
      float c=cos(uModel.w), s=sin(uModel.w);
      mat2 rot=mat2(c,-s,s,c);
      vPosition=aPosition; vPosition.xz=rot*aPosition.xz; vPosition+=uModel.xyz;
      vNormal=aNormal; vNormal.xz=rot*aNormal.xz;
      vColor=aColor; vUv=aUv; vTile=aTile;
      gl_Position=uProjection*vec4(vPosition,1.); vDistance=gl_Position.w;
    }`;
  const surfaceFragment = `
    precision highp float;
    uniform vec3 uSun;
    uniform float uDay, uBaySize, uBrake;
    uniform vec4 uBus, uBay;
    uniform sampler2D uSigns;
    varying vec3 vPosition, vNormal, vColor;
    varying vec2 vUv;
    varying float vTile, vDistance;
    float hash(vec2 p) { return fract(sin(dot(mod(p,251.),vec2(41.17,73.53)))*4375.19); }
    void main() {
      float sky=.5+.5*vNormal.y;
      float sun=max(0.,dot(vNormal,normalize(vec3(uSun.x,max(.16,uSun.y),uSun.z))));
      vec3 light=mix(vec3(.49,.60,.74),vec3(.77,.84,.86),uDay)*(.70+.34*sky);
      light+=vec3(1.,.57,.31)*sun*(.14+.54*smoothstep(-.10,.10,uSun.y));
      vec3 col=vColor*light;
      if (vTile < -3.5) {
        col=vColor*(.43+.97*uBrake);
      } else if (vTile < -2.5) {
        float lane=1.-smoothstep(.045,.12,abs(vUv.x));
        lane*=step(3.3,mod(vUv.y,9.));
        col=mix(col,vec3(.72,.67,.53),lane*.63);
        float pool=pow(.5+.5*cos(vUv.y*.20+.5),4.)*exp(-abs(vUv.x)*.10);
        col+=vec3(.16,.09,.038)*pool;
        vec2 delta=vPosition.xz-uBus.xy;
        float fore=dot(delta,uBus.zw), side=dot(delta,vec2(uBus.w,-uBus.z));
        float beam=smoothstep(2.,4.,fore)*(1.-smoothstep(4.,24.,fore))*
          (1.-smoothstep(.6,1.4+max(0.,fore)*.15,abs(abs(side)-.76)));
        col+=vec3(.49,.39,.23)*beam;
        col*=mix(.41,1.,smoothstep(.68,1.22,length(vec2(side/1.48,fore/3.95))));
        col+=vec3(.32,.037,.016)*uBrake*exp(-side*side*.45)*exp(-abs(fore+4.3));
        vec2 bay=vPosition.xz-uBay.xy;
        vec2 local=vec2(dot(bay,vec2(uBay.w,-uBay.z)),dot(bay,uBay.zw));
        vec2 edge=abs(local)-vec2(1.6,uBaySize);
        float box=max(edge.x,edge.y);
        float stripe=1.-smoothstep(.055,.14,abs(box));
        float hatch=step(.72,fract((local.x+local.y)*.32))*smoothstep(-1.,-.6,box)*(1.-smoothstep(-.2,0.,box));
        col=mix(col,vec3(.98,.73,.26),stripe+.34*hatch);
        col+=vec3(.10,.057,.02)*(1.-smoothstep(-.2,.16,box));
      } else if (vTile < -1.5) {
        col=vColor*(1.05-.20*uDay);
      } else if (vTile > 2.5 && vTile < 3.5) {
        col=texture2D(uSigns,vUv).rgb*(1.06-.12*uDay);
      } else if (vTile > 3.5) {
        col=vColor*light+vec3(.07,.16,.21)*(.55+.42*sin(vPosition.y*1.9+vPosition.x*.34));
      } else if (vTile > -.5) {
        vec2 grid=vUv/vec2(vTile<.5?2.95:2.15,3.2);
        vec2 f=fract(grid), cell=floor(grid);
        float pane=smoothstep(.12,.20,f.x)*(1.-smoothstep(.80,.88,f.x))*
          smoothstep(.18,.24,f.y)*(1.-smoothstep(.78,.86,f.y));
        if(vTile>.5 && vTile<1.5) pane=smoothstep(.045,.11,f.x)*(1.-smoothstep(.90,.96,f.x))*
          smoothstep(.055,.12,f.y)*(1.-smoothstep(.82,.90,f.y));
        float noise=hash(cell+floor(vColor.rg*61.));
        vec3 window=mix(vec3(.105,.19,.23),mix(vec3(.98,.68,.37),vec3(.54,.86,.84),step(.72,noise)),
          smoothstep(.40+.16*uDay,.52+.16*uDay,noise));
        float lod=1.-smoothstep(210.,570.,vDistance);
        col=mix(col,mix(vec3(.35,.43,.46),window,lod),mix(.46,pane,lod));
        col*=.81+.19*smoothstep(0.,18.,vPosition.y);
      }
      float fog=1.-exp(-max(0.,vDistance-35.)*.00165);
      col=mix(col,mix(vec3(.25,.33,.41),vec3(.55,.58,.59),uDay),fog);
      gl_FragColor=vec4(col,1.);
    }`;
  const surfaces = [['aPosition',3],['aNormal',3],['aUv',2],['aTile',1],['aColor',3]];
  function required(handle) { if (!handle) throw new Error('圖像記憶體不足'); return handle; }
  function view(route, distance, aspect, overview, speed) {
    let eye, target, half;
    if (overview) {
      const span=Math.max(1,1/aspect), reach=span*700;
      target=[-7,42,-210]; eye=M.add(target,[reach*.54,reach*.77,reach*.80]); half=.46;
    } else {
      const back=MapData.poseAt(route,distance-10.8-speed*.20), bus=MapData.poseAt(route,distance);
      const ahead=MapData.poseAt(route,distance+3);
      eye=[back.x,4.65+speed*.045,back.z]; target=[M.mix(bus.x,ahead.x,.42),2.69,M.mix(bus.z,ahead.z,.42)];
      half=Math.max(.62,.59/aspect);
    }
    const basis=M.cameraBasis(eye,target), lens=[half*aspect,half];
    const matrix=M.multiply(M.perspective(2*Math.atan(half),aspect,overview?4:.32,overview?5000:1700),M.viewMatrix(eye,basis));
    return {basis,lens,matrix};
  }
  class Renderer {
    constructor(canvas,district) {
      this.canvas=canvas; this.district=district;
      this.gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'});
      if (!this.gl) throw new Error('需要 WebGL 同硬件加速');
      this.buffers=[]; this.programs=[]; this.attributes=0;
      const gl=this.gl;
      try {
        this.sky=this.program(skyVertex,skyFragment,[['aPosition',2]],['uForward','uRight','uUp','uSun','uLens','uDay']);
        this.surface=this.program(surfaceVertex,surfaceFragment,surfaces,['uProjection','uModel','uSun','uDay','uSigns','uBus','uBay','uBaySize','uBrake']);
        this.triangle=this.upload(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]));
        const mesh=chunks=>chunks.map(c=>({vertices:this.upload(gl.ARRAY_BUFFER,c.vertices),
          indices:this.upload(gl.ELEMENT_ARRAY_BUFFER,c.indices),count:c.indices.length}));
        this.world=mesh(Models.buildWorld(district)); this.bus=mesh(Models.buildBus());
        this.door=mesh(Models.buildDoor()); this.passenger=mesh(Models.buildPassenger());
        this.atlas=required(gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D,this.atlas);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,Models.paintSigns(document.createElement('canvas')));
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
        gl.depthFunc(gl.LEQUAL);
      } catch (error) { this.dispose(); throw error; }
    }
    program(vertex,fragment,fields,names) {
      const gl=this.gl, id=required(gl.createProgram()); this.programs.push(id);
      for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const sh=required(gl.createShader(type));
        try {
          gl.shaderSource(sh,src); gl.compileShader(sh);
          if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
          gl.attachShader(id,sh);
        } finally { gl.deleteShader(sh); }
      }
      fields.forEach(([name],i)=>gl.bindAttribLocation(id,i,name)); gl.linkProgram(id);
      if (!gl.getProgramParameter(id,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id));
      return {id,u:Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(id,n)]))};
    }
    upload(target,data) {
      const gl=this.gl, b=required(gl.createBuffer());
      this.buffers.push(b); gl.bindBuffer(target,b); gl.bufferData(target,data,gl.STATIC_DRAW); return b;
    }
    resize(dpr,quality) {
      const c=this.canvas, w=Math.max(1,c.clientWidth),h=Math.max(1,c.clientHeight);
      const scale=Math.min(dpr,1.6,Math.sqrt(1500000/(w*h)))*quality;
      const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
      if(c.width!==width || c.height!==height) { c.width=width; c.height=height; }
    }
    useAttributes(n) {
      const gl=this.gl;
      for(let i=this.attributes;i<n;i++) gl.enableVertexAttribArray(i);
      for(let i=n;i<this.attributes;i++) gl.disableVertexAttribArray(i);
      this.attributes=n;
    }
    draw(mesh,x,y,z,angle) {
      const gl=this.gl;
      gl.uniform4f(this.surface.u.uModel,x,y,z,angle);
      for(const chunk of mesh) {
        gl.bindBuffer(gl.ARRAY_BUFFER,chunk.vertices); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,chunk.indices);
        let offset=0;
        for(let i=0;i<surfaces.length;i++) {
          const size=surfaces[i][1]; gl.vertexAttribPointer(i,size,gl.FLOAT,false,48,offset); offset+=size*4;
        }
        gl.drawElements(gl.TRIANGLES,chunk.count,gl.UNSIGNED_SHORT,0);
      }
    }
    render(state,overview,brake,radius) {
      const gl=this.gl, d=this.district, c=this.canvas;
      const minute=Conditions.sunsetMinute-5+Math.min(46,state.elapsed*.27);
      const day=Conditions.lightAt(minute).daylight, sun=Conditions.sunAt(minute).direction;
      const cam=view(d.route,state.metres,c.width/c.height,overview,state.speed);
      const bus=MapData.poseAt(d.route,state.metres), stop=d.stops[Math.min(state.stop,d.stops.length-1)];
      const bay=stop.pose, dir=[Math.sin(bus.angle),Math.cos(bus.angle)];
      gl.viewport(0,0,c.width,c.height); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(this.sky.id);
      const sk=this.sky.u;
      gl.uniform3fv(sk.uForward,cam.basis.forward);gl.uniform3fv(sk.uRight,cam.basis.right);gl.uniform3fv(sk.uUp,cam.basis.up);
      gl.uniform2fv(sk.uLens,cam.lens); gl.uniform3fv(sk.uSun,sun); gl.uniform1f(sk.uDay,day);
      this.useAttributes(1);gl.bindBuffer(gl.ARRAY_BUFFER,this.triangle);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.useProgram(this.surface.id);
      this.useAttributes(surfaces.length);
      const u=this.surface.u;
      gl.uniformMatrix4fv(u.uProjection,false,cam.matrix); gl.uniform3fv(u.uSun,sun);gl.uniform1f(u.uDay,day);
      gl.uniform4f(u.uBus,bus.x,bus.z,...dir); gl.uniform1f(u.uBrake,brake||state.speed<.4?1:0);
      gl.uniform4f(u.uBay,bay.x,bay.z,Math.sin(bay.angle),Math.cos(bay.angle));
      gl.uniform1f(u.uBaySize,radius); gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.atlas);gl.uniform1i(u.uSigns,0);
      this.draw(this.world,0,0,0,0); this.draw(this.bus,bus.x,.08,bus.z,bus.angle);
      const boarding=state.phase==='boarding' || (state.phase==='paused' && state.resumedPhase==='boarding');
      const slide=boarding?M.ease(Math.min(state.doorTime/.3,(1.6-state.doorTime)/.3))*.86:0;
      this.draw(this.door,bus.x-dir[0]*slide,.08,bus.z-dir[1]*slide,bus.angle);
      for(let i=state.stop;i<d.stops.length;i++) {
        const p=d.stops[i].pose, c=Math.cos(p.angle),s=Math.sin(p.angle);
        const t=boarding && i===state.stop ? M.ease((state.doorTime-.22)/.98):0;
        if(t>=1) continue;
        const px=p.x+c*2.7+s*2.2,pz=p.z-s*2.7+c*2.2;
        this.draw(this.passenger,M.mix(px,bus.x+dir[0]*1.8+c,t),.10+.27*t,M.mix(pz,bus.z+dir[1]*1.8-s,t),p.angle-1.57);
      }
      const clip=M.transform(cam.matrix,[bay.x+Math.cos(bay.angle)*2.95,4.5,bay.z-Math.sin(bay.angle)*2.95,1]);
      return {minute,bus,marker:clip[3]>0?[.5+.5*clip[0]/clip[3],.5-.5*clip[1]/clip[3]]:null};
    }
    dispose() {
      for(const b of this.buffers) this.gl.deleteBuffer(b);
      for(const p of this.programs) this.gl.deleteProgram(p);
      if(this.atlas) this.gl.deleteTexture(this.atlas);
    }
  }
  return {Renderer,view};
});
