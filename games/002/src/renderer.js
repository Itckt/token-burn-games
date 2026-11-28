(() => {
  "use strict";
  const {math:M,arena:A,game:{RULES},mesh:{Builder,STRIDE,TAU},art,relay:Relay,deck:Deck,signal:Signal,supply:Supply,freight:Freight}=Slipwake;
  const YAW=-0.245, PITCH=0.855, UP=[0,1,0], IDENTITY=M.model();
  const TEAM=[[0.39,1.0,0.85],[1.0,0.43,0.30]], PEARL=[1,0.98,0.79], AMBER=[1,0.75,0.33];
  const ICE=[0.64,0.86,1.0], VIOLET=[0.79,0.72,1.0];
  const ARENA_EYE=[Math.sin(YAW)*Math.cos(PITCH),Math.sin(PITCH),Math.cos(YAW)*Math.cos(PITCH)];
  const shadowCircle=Array.from({length:19},(_,i)=>[Math.sin(TAU*i/18),Math.cos(TAU*i/18)]);
  const WATER_DRIFT=.83/5.7;
  const shadowVarying=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    varying highp vec3 vLight;
    #else
    varying mediump vec3 vLight;
    #endif
  `;
  const vertex=`
    attribute vec3 aPosition, aNormal, aColor;
    attribute float aGlow;
    uniform mat4 uVP, uModel, uLight;
    varying mediump vec3 vWorld, vNormal, vColor;
    ${shadowVarying}
    varying mediump float vGlow;
    void main() {
      vec4 w = uModel * vec4(aPosition,1.0);
      vWorld=w.xyz;
      vNormal=(uModel*vec4(aNormal,0.0)).xyz;
      vColor=aColor; vGlow=aGlow;
      vLight=(uLight*w).xyz*0.5+0.5;
      gl_Position=uVP*w;
    }`;
  const precision=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
  `;
  const lighting=precision+`
    varying mediump vec3 vWorld, vNormal, vColor;
    ${shadowVarying}
    varying mediump float vGlow;
    // Packed RG depth must not pass through the sampler's default low precision.
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    uniform highp sampler2D uMap;
    #else
    uniform mediump sampler2D uMap;
    #endif
    uniform float uTexel, uFlash;
    uniform vec3 uSun, uSunColor, uAmbientGround, uAmbientSky, uHazeColor, uViewField;
    uniform float uHaze;
    float visibility(vec2 offset,float bias) {
      if (any(lessThan(vLight,vec3(0.))) || any(greaterThan(vLight,vec3(1.)))) return 1.;
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      highp vec2 depth=texture2D(uMap,vLight.xy+offset*uTexel).rg;
      #else
      mediump vec2 depth=texture2D(uMap,vLight.xy+offset*uTexel).rg;
      #endif
      return step(vLight.z-bias,depth.r+depth.g/255.0);
    }
    void main() {
      vec3 n=normalize(vNormal);
      float sun=max(dot(n,uSun),0.);
      // Grazing afternoon light magnifies one shadow texel across the quay.
      // A slope-aware receiver bias avoids the old vertical self-shadow bands.
      float bias=.00065+uTexel*(1.-sun)/max(sun,.12);
      float visibility4=(visibility(vec2(-0.8,-0.6),bias)+visibility(vec2(0.6,-0.8),bias)
        +visibility(vec2(0.8,0.6),bias)+visibility(vec2(-0.6,0.8),bias))*0.25;
      // One bounded static map serves the match and nearby working equipment.
      // Farther survey scenery keeps directional/ambient light; smoothly retiring
      // its shadow avoids magnifying packed-depth precision over huge polygons.
      float viewDistance=length(vWorld.xz-uViewField.xy)*uViewField.z;
      float shadowRange=1.-smoothstep(28.,34.,viewDistance);
      visibility4=mix(1.,visibility4,shadowRange);
      float sky=n.y*0.5+0.5;
      vec3 ambient=mix(uAmbientGround,uAmbientSky,sky);
      vec3 lit=vColor*(ambient+uSunColor*sun*visibility4);
      lit=mix(lit,vColor*1.16,vGlow);
      lit=mix(lit,vec3(1.,.91,.71),uFlash);
      float haze=smoothstep(18.,58.,viewDistance)*uHaze;
      gl_FragColor=vec4(mix(lit,uHazeColor,haze),1.);
    }`;
  const waterVert=`
    attribute vec3 aPosition;
    uniform mat4 uVP;
    varying mediump vec2 vSea;
    void main(){vSea=aPosition.xz;gl_Position=uVP*vec4(aPosition,1.);}
  `;
  const waterFrag=precision+`
    varying mediump vec2 vSea;
    uniform vec3 uWaterDeep, uWaterShallow, uWaterFoam, uWind, uWaterOffset;
    uniform vec3 uHalfLight, uGlintColor;
    uniform float uQuay;
    float hash(vec2 p){return fract(sin(dot(mod(p,157.),vec2(43.17,17.31)))*1371.14);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 flow=normalize(uWind.xz);
      // One translating coordinate field makes every wave feature travel TO
      // the wind's flow direction, instead of reversing it with a +time phase.
      vec2 moving=vSea-uWaterOffset.xz;
      vec2 p=vec2(dot(moving,vec2(flow.y,-flow.x)),dot(moving,flow));
      float swell=noise(p*.16);
      vec3 col=mix(uWaterDeep,uWaterShallow,swell);
      float a=p.y*5.7+sin(p.x*1.07)*.73+noise(p*.53)*3.0;
      float crest=smoothstep(.90,.99,cos(a))*smoothstep(.49,.78,noise(p*vec2(.48,1.02)));
      float fine=smoothstep(.968,.995,cos(a*2.37+p.x*.49))*smoothstep(.53,.8,noise(p*1.2));
      col+=uWaterFoam*(crest*.65+fine*.32);
      // The working quay joins the land behind it; only its seaward edge foams.
      float dist=vSea.y-9.54;
      float foam=1.-smoothstep(.04,.20,abs(dist-.23-.11*sin(a*.7)));
      col+=uWaterFoam*foam*uQuay;
      col*=1.-uQuay*.17*(1.-smoothstep(0.,2.3,dist));
      vec2 slope=flow*(.32*sin(a)+.18*sin(a*2.37+p.x*.49))+
        vec2(flow.y,-flow.x)*(.22*sin(p.x*1.07+p.y*.28));
      float glint=pow(max(dot(normalize(vec3(slope.x,1.,slope.y)),uHalfLight),0.),40.);
      col+=uGlintColor*glint*(.09+.34*swell);
      gl_FragColor=vec4(col,1.);
    }`;
  const depthVert=`attribute vec3 aPosition;uniform mat4 uVP;void main(){gl_Position=uVP*vec4(aPosition,1.);}`;
  const depthFrag=precision+`void main(){float d=gl_FragCoord.z*255.;gl_FragColor=vec4(floor(d)/255.,fract(d),0.,1.);}`;
  const fxVert=`attribute vec3 aPosition;attribute vec4 aTint;uniform mat4 uVP;varying mediump vec4 vTint;
    void main(){vTint=aTint;gl_Position=uVP*vec4(aPosition,1.);}`;
  const fxFrag=precision+`varying mediump vec4 vTint;void main(){gl_FragColor=vTint;}`;
  function program(gl,vs,fs,uniforms) {
    const p=gl.createProgram();
    try {
      for (const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
        const shader=gl.createShader(kind);
        try {
          gl.shaderSource(shader,source); gl.compileShader(shader);
          if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
          gl.attachShader(p,shader);
        } finally { gl.deleteShader(shader); }
      }
      ["aPosition","aNormal","aColor","aGlow","aTint"].forEach((attr,i)=>gl.bindAttribLocation(p,i,attr));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const u={program:p};
      for (const key of uniforms.split(" ")) u[key]=gl.getUniformLocation(p,key);
      return u;
    } catch (error) {
      gl.deleteProgram(p);
      throw error;
    }
  }
  function upload(gl,data) {
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    return {buffer,count:data.length/STRIDE};
  }
  function bind(gl,mesh,full=true) {
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,40,0);
    for (let i=1;i<=3;i++) {
      if (full) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12); }
      else gl.disableVertexAttribArray(i);
    }
    gl.disableVertexAttribArray(4);
  }
  function context(canvas,alpha=false) {
    const settings={alpha,antialias:true,depth:true,stencil:false,premultipliedAlpha:false,powerPreference:"high-performance"};
    return canvas.getContext("webgl",settings) || canvas.getContext("experimental-webgl",settings);
  }
  function shadow(gl,stage,light) {
    const size=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const tex=gl.createTexture();
    let fbo=null,depth=null,p=null,actualSize=size;
    try {
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      fbo=gl.createFramebuffer(); depth=gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth); gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE) {
        p=program(gl,depthVert,depthFrag,"uVP");
        gl.viewport(0,0,size,size); gl.clearColor(1,1,1,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.useProgram(p.program); gl.uniformMatrix4fv(p.uVP,false,light);
        bind(gl,stage,false); gl.drawArrays(gl.TRIANGLES,0,stage.count);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
        actualSize=1;
      }
    } catch (error) {
      gl.deleteTexture(tex);
      throw error;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if (p) gl.deleteProgram(p.program);
      if (fbo) gl.deleteFramebuffer(fbo);
      if (depth) gl.deleteRenderbuffer(depth);
    }
    return {tex,size:actualSize};
  }
  class Batch {
    constructor(gl) { this.gl=gl; this.buffer=gl.createBuffer(); this.data=new Float32Array(16384); this.length=0; }
    point(x,y,z,c,a) {
      if (this.length+7>this.data.length) {
        const bigger=new Float32Array(this.data.length*2); bigger.set(this.data); this.data=bigger;
      }
      const d=this.data,i=this.length;
      d[i]=x;d[i+1]=y;d[i+2]=z;d[i+3]=c[0];d[i+4]=c[1];d[i+5]=c[2];d[i+6]=a;this.length+=7;
    }
    ring(x,y,z,r,w,col,alpha,start=0,end=TAU,segments=40) {
      for (let i=0;i<segments;i++) {
        const a=start+(end-start)*i/segments,b=start+(end-start)*(i+1)/segments;
        const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
        const p=(s,c,rad)=>this.point(x+s*rad,y,z+c*rad,col,alpha);
        p(sa,ca,r);p(sb,cb,r);p(sb,cb,r-w);p(sa,ca,r);p(sb,cb,r-w);p(sa,ca,r-w);
      }
    }
    blob(x,z,rx,rz,y=0.053,axisX=1,axisZ=0) {
      const col=[0.075,0.14,0.15];
      for (let i=0;i<18;i++) {
        this.point(x,y,z,col,0.53);
        for (let j=i;j<=i+1;j++) {
          const u=rx*shadowCircle[j][0],v=rz*shadowCircle[j][1];
          this.point(x+axisX*u-axisZ*v,y,z+axisZ*u+axisX*v,col,0);
        }
      }
    }
    runnerShadow(x,z,sun) {
      const flat=Math.hypot(sun[0],sun[2]), axisX=flat ? -sun[0]/flat : 1, axisZ=flat ? -sun[2]/flat : 0;
      const reach=Math.min(4.6,1.6*flat/Math.max(.12,sun[1]));
      this.blob(x+axisX*reach*.45,z+axisZ*reach*.45,.65+reach*.5,.56,.103,axisX,axisZ);
    }
    strip(x,z,ex,ez,y,w,col,alpha) {
      const dx=ex-x,dz=ez-z,n=Math.hypot(dx,dz)||1,a=-dz*w/n/2,b=dx*w/n/2;
      this.point(x+a,y,z+b,col,alpha);this.point(ex+a,y,ez+b,col,alpha);this.point(ex-a,y,ez-b,col,alpha);
      this.point(x+a,y,z+b,col,alpha);this.point(ex-a,y,ez-b,col,alpha);this.point(x-a,y,z-b,col,alpha);
    }
    cable(x,y,z,ex,ey,ez,width,color,alpha,yaw=YAW) {
      const a=Math.cos(yaw)*width/2,b=-Math.sin(yaw)*width/2;
      this.point(x-a,y,z-b,color,alpha); this.point(x+a,y,z+b,color,alpha); this.point(ex+a,ey,ez+b,color,alpha);
      this.point(x-a,y,z-b,color,alpha); this.point(ex+a,ey,ez+b,color,alpha); this.point(ex-a,ey,ez-b,color,alpha);
    }
    draw(gl,p,vp) {
      if (!this.length) return;
      gl.useProgram(p.program); gl.uniformMatrix4fv(p.uVP,false,vp);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,this.length),gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
      for (let i=1;i<4;i++) gl.disableVertexAttribArray(i);
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4,4,gl.FLOAT,false,28,12);
      gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false); gl.drawArrays(gl.TRIANGLES,0,this.length/7); gl.depthMask(true);
      gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE); this.length=0;
    }
  }
  function makeRig(gl,team,variant) {
    const raw=art.runner(team,variant);
    return Object.fromEntries(Object.entries(raw).map(([k,data])=>[k,upload(gl,data)]));
  }
  function drawOrders(batch,match,time) {
    if (match.focus) {
      const foe=match.actors[match.focus.target];
      for (let i=0;i<4;i++) {
        const a=TAU*(i+0.5)/4, x=Math.sin(a), z=Math.cos(a);
        const r=1.25+0.05*Math.cos(time*6);
        const tipX=foe.x+x*0.89, tipZ=foe.z+z*0.89;
        for (const side of [-1,1]) {
          batch.strip(foe.x+x*r+side*z*0.17,foe.z+z*r-side*x*0.17,tipX,tipZ,0.14,0.075,AMBER,1);
        }
      }
    }
    if (match.rally) {
      const {x,z,remaining}=match.rally, color=TEAM[0];
      const phase=(time*1.4)%1, fade=Math.min(1,remaining*3);
      batch.ring(x,0.095,z,0.68+0.6*phase,0.06,color,(1-phase)*fade,0,TAU,28);
      batch.ring(x,0.096,z,0.56,0.09,color,0.9*fade,0,TAU,24);
      batch.point(x,0.08,z,color,fade); batch.point(x+0.08,0.08,z,color,fade); batch.point(x,1.56,z,color,fade);
      batch.point(x,1.56,z,color,fade); batch.point(x+0.64,1.36,z,color,fade); batch.point(x,1.13,z,color,fade);
    }
    if (match.net) {
      const {x,z,remaining}=match.net, radius=Deck.RULES.netRadius, fade=Math.min(1,remaining*3);
      const top=1.04+0.06*Math.sin(time*5);
      batch.ring(x,0.09,z,radius,0.075,ICE,0.92*fade,0,TAU,12);
      batch.ring(x,top,z,radius,0.042,ICE,0.8*fade,0,TAU,12);
      for (let i=0;i<12;i++) {
        const a=i*TAU/12, b=(i+1)*TAU/12;
        const ax=x+Math.sin(a)*radius, az=z+Math.cos(a)*radius;
        const bx=x+Math.sin(b)*radius, bz=z+Math.cos(b)*radius;
        batch.point(ax,top,az,ICE,0.27*fade); batch.point(bx,top,bz,ICE,0.27*fade); batch.point(ax,0.09,az,ICE,0.02);
      }
    }
  }
  function drawStation(batch,signal,time) {
    const {x,z}=Signal.stations[signal.station], r=Signal.RULES.radius;
    const color=TEAM[signal.owner] || VIOLET;
    for (let i=0;i<4;i++) {
      const a=i*TAU/4, tint=signal.contested ? TEAM[i%2] : color;
      batch.ring(x,0.145,z,r,0.135,tint,0.98,a+0.045,a+TAU/4-0.045,12);
      const h=0.41+0.1*Math.sin(time*3);
      const px=x+Math.sin(a)*r, pz=z+Math.cos(a)*r;
      const tx=Math.cos(a)*0.13,tz=-Math.sin(a)*0.13;
      batch.point(px-tx,0.14,pz-tz,tint,0.9);
      batch.point(px+tx,0.14,pz+tz,tint,0.9);
      batch.point(px,h,pz,tint,0.1);
    }
    if (signal.progress>0) {
      batch.ring(x,0.14,z,r-0.22,0.08,color,1,0,TAU*signal.progress/Signal.RULES.pointTime,36);
    }
    if (signal.remaining<=Signal.RULES.previewTime) {
      const next=Signal.stations[Signal.nextStation(signal)];
      for (let i=0;i<8;i++) {
        const a=i*TAU/8+time*0.45;
        batch.ring(next.x,0.14,next.z,r,0.09,VIOLET,0.7,a,a+0.39,4);
      }
    }
  }
  function passGuide(batch,actors,carrier,aim) {
    const dx=aim[0]-carrier.x,dz=aim[2]-carrier.z;
    const yaw=Math.hypot(dx,dz)>0.025 ? Math.atan2(dx,dz) : carrier.yaw;
    const sx=Math.sin(yaw), sz=Math.cos(yaw), reach=Relay.RULES.passRange;
    const end=Relay.trace(actors,carrier,carrier.x,carrier.z,sx*reach,sz*reach);
    const distance=Math.hypot(end.x-carrier.x,end.z-carrier.z);
    const color=end.receiver ? TEAM[end.receiver.team] : AMBER;
    for (let d=0.85;d<distance-0.15;d+=0.62) {
      const to=Math.min(distance-0.15,d+0.32);
      batch.strip(carrier.x+d*sx,carrier.z+d*sz,carrier.x+to*sx,carrier.z+to*sz,0.16,0.065,color,0.85);
    }
    batch.ring(end.x,0.17,end.z,0.24,0.064,color,0.95,0,TAU,16);
  }
  function traceAim(player,aim) {
    const x=aim?.[0], z=aim?.[2];
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const dx=x-player.x, dz=z-player.z, distance=Math.hypot(dx,dz);
    if (distance<0.025) return {x:player.x,z:player.z,dx:Math.sin(player.yaw),dz:Math.cos(player.yaw),distance:0,blocked:false,rangeLimited:false};
    const reach=Math.min(distance,RULES.shotSpeed*RULES.shotLife);
    const sx=dx/distance, sz=dz/distance;
    // Use the projectile's own cover padding and launch point. The guide never
    // promises a path through cover or past the finite primary-shot lifetime.
    const solid=A.firstSolid(player.x,player.z,sx*reach,sz*reach,0.06);
    const travelled=reach*Math.min(1,solid.fraction);
    return {x:player.x+sx*travelled,z:player.z+sz*travelled,dx:sx,dz:sz,distance:travelled,
      blocked:solid.fraction<=1,rangeLimited:distance>RULES.shotSpeed*RULES.shotLife+1e-7};
  }
  function shotGuide(batch,player,aim,time) {
    const trace=traceAim(player,aim);
    if (!trace) return;
    const color=trace.blocked ? AMBER : trace.rangeLimited ? ICE : PEARL;
    const pulse=0.76+0.12*Math.sin(time*4);
    for (let d=1.15;d<trace.distance-0.27;d+=0.70) {
      const to=Math.min(trace.distance-0.27,d+0.24);
      batch.strip(player.x+d*trace.dx,player.z+d*trace.dz,player.x+to*trace.dx,player.z+to*trace.dz,0.16,0.035,color,0.27);
    }
    batch.ring(trace.x,0.17,trace.z,trace.blocked ? 0.25 : 0.28,0.045,color,pulse,0,TAU,20);
    if (trace.blocked) {
      for (const s of [-1,1]) batch.strip(trace.x-0.12,trace.z+s*0.12,trace.x+0.12,trace.z-s*0.12,0.175,0.035,AMBER,0.92);
    } else {
      for (const s of [-1,1]) batch.strip(trace.x+s*0.32,trace.z,trace.x+s*0.43,trace.z,0.175,0.035,color,0.88);
    }
  }
  const DEFAULT_ENVIRONMENT=Object.freeze({
    sunDirection:[-20,35,17],sunColor:[.55,.47,.35],ambientGround:[.39,.46,.49],ambientSky:[.64,.72,.75],
    skyColor:[.14,.26,.29],hazeColor:[.32,.49,.52],hazeStrength:.25,
    waterDeep:[.105,.229,.262],waterShallow:[.205,.370,.392],waterFoam:[.12,.17,.15],
    windDirection:[0,0,1],waveSpeed:1
  });
  function environmentValues(preset=DEFAULT_ENVIRONMENT) {
    const source=preset.render || preset, result={};
    for (const [key,fallback] of Object.entries(DEFAULT_ENVIRONMENT)) {
      const value=source[key] ?? fallback;
      if (Array.isArray(fallback)) {
        if (!value || value.length!==3 || !Array.from(value).every(Number.isFinite)) throw new TypeError("Invalid environment "+key);
        result[key]=Array.from(value);
      } else {
        if (!Number.isFinite(value) || value<0) throw new TypeError("Invalid environment "+key);
        result[key]=value;
      }
    }
    if (Math.hypot(...result.sunDirection)<1e-5 || Math.hypot(result.windDirection[0],result.windDirection[2])<1e-5) {
      throw new TypeError("Environment directions must have a finite length");
    }
    result.sunDirection=M.unit(result.sunDirection);
    result.windDirection=M.unit([result.windDirection[0],0,result.windDirection[2]]);
    result.hazeStrength=M.clamp(result.hazeStrength,0,1);
    return result;
  }
  class Renderer {
    constructor(canvas,preset) {
      this.canvas=canvas;
      const gl=this.gl=context(canvas);
      if (!gl) throw Error("WebGL is unavailable");
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
      this.surface=program(gl,vertex,lighting,"uVP uModel uLight uMap uTexel uFlash uSun uSunColor uAmbientGround uAmbientSky uHazeColor uHaze uViewField");
      this.seaProgram=program(gl,waterVert,waterFrag,"uVP uWaterOffset uWaterDeep uWaterShallow uWaterFoam uWind uHalfLight uGlintColor uQuay");
      this.particleProgram=program(gl,fxVert,fxFrag,"uVP");
      this.stage=upload(gl,art.world());
      this.core=upload(gl,art.relayCore());
      this.gates=upload(gl,art.relayGates());
      this.pads=upload(gl,art.signalPads());
      this.crate=upload(gl,art.supplyCrate());
      this.track=upload(gl,art.freightTrack());
      this.cart=upload(gl,art.freightCart());
      const sea=new Builder(); sea.tile(0,-1.9,0,220,220,"#ffffff");
      this.sea=upload(gl,sea.finish());
      this.realScene=art.realScene;
      this.map=null;this.lightKey="";this.environmentKey="";
      const location=Slipwake.siteData && {latitude:Slipwake.siteData.origin[1],longitude:Slipwake.siteData.origin[0],axisBearing:Slipwake.siteData.axisBearing};
      this.setEnvironment(preset || Slipwake.environment?.getPreset("nov-noon",location) || DEFAULT_ENVIRONMENT);
      this.rigs=Array.from({length:6},(_,i)=>makeRig(gl,i<3?0:1,i%3));
      this.batch=new Batch(gl); this.focusX=0;this.focusZ=0;this.clock=0;this.reducedMotion=false;this.sceneOverview=false;
      this.width=1;this.height=1;
      this.camera(0,0,0);
    }
    setEnvironment(preset) {
      // All presets reuse the same uploaded mesh. Only a changed sun requires a
      // fresh static shadow, and an unsuccessful rebuild leaves the old map intact.
      const next=environmentValues(preset), key=JSON.stringify(next);
      if (key===this.environmentKey) return false;
      const lightKey=next.sunDirection.join(",");
      if (!this.map || lightKey!==this.lightKey) {
        const eye=next.sunDirection.map(v=>v*60), up=Math.abs(next.sunDirection[1])>.98 ? [0,0,1] : UP;
        const light=M.multiply(M.ortho(-40,40,-34,34,1,130),M.lookAt(eye,[0,0,0],up));
        const map=shadow(this.gl,this.stage,light), old=this.map;
        this.map=map;this.light=light;this.lightKey=lightKey;
        if (old) this.gl.deleteTexture(old.tex);
        if (this.district?.map) {
          this.gl.deleteTexture(this.district.map.tex);
          this.district.map=null;
        }
      }
      this.environment=next;this.environmentKey=key;
      return true;
    }
    setSceneOverview(enabled) {
      const value=Boolean(enabled);
      if (value===this.sceneOverview) return false;
      this.sceneOverview=value;this.lastX=undefined;this.lastZ=undefined;
      this.camera(0,0,0);
      return true;
    }
    resize() {
      const canvas=this.canvas, width=canvas.clientWidth||1,height=canvas.clientHeight||1;
      const dpr=Math.min(globalThis.devicePixelRatio||1,1.7,Math.sqrt(2250000/(width*height)));
      const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w;canvas.height=h; }
      return {width,height};
    }
    camera(x,z,dt) {
      const {width,height}=this.resize();
      const follow=1-Math.exp(-3.0*dt), aspect=width/height;
      this.focusX=M.mix(this.focusX,x*(aspect<1.1 ? 0.62 : 0.17),follow);
      this.focusZ=M.mix(this.focusZ,z*0.24,follow);
      const target=this.sceneOverview ? [20,0.24,-31] : [this.focusX,0.24,this.focusZ];
      if (width===this.width && height===this.height && this.lastX===target[0] && this.lastZ===target[2]) return;
      this.width=width;this.height=height;this.lastX=target[0];this.lastZ=target[2];
      const halfH=this.sceneOverview ? Math.max(43,65/aspect) : Math.max(9.75,Math.min(15.8,16.55/aspect));
      this.pixelsPerUnit=height/(2*halfH);
      const eye=[target[0]+Math.sin(YAW)*27, target[1]+Math.tan(PITCH)*27,target[2]+Math.cos(YAW)*27];
      this.vp=M.multiply(M.ortho(-halfH*aspect,halfH*aspect,-halfH,halfH,0.5,105),M.lookAt(eye,target,UP));
      this.inv=M.inverse(this.vp);
    }
    locate(x,y,z) {
      const p=M.project(this.vp,x,y,z);
      return {x:(p[0]+1)*0.5*this.width,y:(1-p[1])*0.5*this.height};
    }
    pickRunner(x,y,actors,passing=false) {
      // The top of a runner projects above its feet. A click on either should aim at it.
      let closest=null, best=Infinity;
      const radius=0.57*this.pixelsPerUnit;
      for (const a of actors) {
        if (!a.hp || a.id===0 || (!passing && !a.team) || (passing && (a.shield>0 || a.dashLeft>0))) continue;
        const head=this.locate(a.x,1.78,a.z), foot=this.locate(a.x,0.26,a.z);
        const dy=y-M.clamp(y,head.y,foot.y), distance=Math.hypot(x-foot.x,dy);
        if (distance<=radius && distance<best) { best=distance; closest=a; }
      }
      return closest;
    }
    pick(x,y,actors=[],passing=false) {
      const runner=this.pickRunner(x,y,actors,passing);
      if (runner) return [runner.x,0,runner.z];
      return M.groundPoint(this.inv,2*x/this.width-1,1-2*y/this.height);
    }
    drawMesh(mesh,transform,flash=0) {
      const g=this.gl,p=this.surface;
      bind(g,mesh); g.uniformMatrix4fv(p.uModel,false,transform); g.uniform1f(p.uFlash,flash);
      g.drawArrays(g.TRIANGLES,0,mesh.count);
    }
    beginSurface(vp,light,map,field) {
      const gl=this.gl,p=this.surface,env=this.environment;
      gl.viewport(0,0,this.canvas.width,this.canvas.height);
      gl.clearColor(...env.skyColor,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(p.program);gl.uniformMatrix4fv(p.uVP,false,vp);gl.uniformMatrix4fv(p.uLight,false,light);
      gl.uniform3fv(p.uSun,env.sunDirection);gl.uniform3fv(p.uSunColor,env.sunColor);
      gl.uniform3fv(p.uAmbientGround,env.ambientGround);gl.uniform3fv(p.uAmbientSky,env.ambientSky);
      gl.uniform3fv(p.uHazeColor,env.hazeColor);gl.uniform1f(p.uHaze,env.hazeStrength);
      gl.uniform3fv(p.uViewField,field);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,map.tex);gl.uniform1i(p.uMap,0);gl.uniform1f(p.uTexel,1/map.size);
    }
    drawWater(vp,mesh,eyeDirection,quay) {
      const gl=this.gl, water=this.seaProgram, env=this.environment;
      gl.useProgram(water.program);gl.uniformMatrix4fv(water.uVP,false,vp);
      gl.uniform3fv(water.uWaterDeep,env.waterDeep);gl.uniform3fv(water.uWaterShallow,env.waterShallow);
      gl.uniform3fv(water.uWaterFoam,env.waterFoam);gl.uniform3fv(water.uWind,env.windDirection);
      gl.uniform3fv(water.uHalfLight,M.unit(env.sunDirection.map((v,i)=>v+eyeDirection[i])));
      gl.uniform3fv(water.uGlintColor,env.sunColor);gl.uniform1f(water.uQuay,quay);
      const drift=this.clock*env.waveSpeed*WATER_DRIFT;
      gl.uniform3fv(water.uWaterOffset,[env.windDirection[0]*drift,0,env.windDirection[2]*drift]);
      bind(gl,mesh,false);gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    }
    districtGeometry() {
      if (!this.district) {
        const gl=this.gl, sea=new Builder();
        sea.tile(-80,-1.93,20,1850,1700,"#ffffff");
        this.district={stage:upload(gl,Slipwake.district.world()),sea:upload(gl,sea.finish()),map:null};
      }
      return this.district;
    }
    lightDistrict(d) {
      if (!d.map) {
        const center=[-95,0,-82],eye=center.map((v,i)=>v+this.environment.sunDirection[i]*540);
        const up=Math.abs(this.environment.sunDirection[1])>.98 ? [0,0,1] : UP;
        const light=M.multiply(M.ortho(-378,378,-330,330,1,1120),M.lookAt(eye,center,up));
        d.map=shadow(this.gl,d.stage,light);
        d.light=light;
      }
    }
    prepareCourier() {
      const d=this.districtGeometry();
      if (!d.drone) {
        const art=Slipwake.district;
        d.drone=upload(this.gl,art.drone());
        d.post=upload(this.gl,art.gate(true));
        d.charge=upload(this.gl,art.gate(false));
      }
      this.lightDistrict(d);
    }
    renderCourier(run,dt,overview=false) {
      if (!this.district?.drone || !this.district.map) this.prepareCourier();
      const f=Slipwake.courier,d=this.district,scale=Slipwake.siteData.metresPerUnit;
      const {width,height}=this.resize(),aspect=width/height;
      const point=f.position(run.distance,run.offset), lead=f.position(run.distance+17), tail=f.position(run.distance-8);
      const yaw=Math.atan2(lead.x-tail.x,lead.z-tail.z), altitude=f.altitude/scale;
      const look=overview ? [-84,0,-68] : [lead.x/scale,altitude-.6,lead.z/scale];
      const eyeVector=overview ? [45,320,250] : [-Math.sin(yaw)*45,35,-Math.cos(yaw)*45];
      const eye=look.map((v,i)=>v+eyeVector[i]);
      const halfH=overview ? Math.max(123,310/aspect) : Math.max(16.5,12/aspect);
      const vp=M.multiply(M.ortho(-halfH*aspect,halfH*aspect,-halfH,halfH,.3,overview ? 1000 : 185),M.lookAt(eye,look,UP));
      this.beginSurface(vp,d.light,d.map,[look[0],look[2],overview ? .075 : .66]);
      this.drawMesh(d.stage,IDENTITY);
      if (!this.reducedMotion) this.clock+=dt;
      const b=this.batch;
      const beacon=(gate,isPost)=>{
        const p=f.position(gate.at,gate.side*f.lane), x=p.x/scale,z=p.z/scale;
        const col=isPost ? AMBER : TEAM[0];
        if (overview) {
          b.ring(x,altitude+.1,z,7,1.8,col,.98,0,TAU,32);
          return;
        }
        this.drawMesh(isPost ? d.post : d.charge,M.model(x,altitude,z,p.yaw));
        b.ring(x,.22,z,isPost ? 1.9 : 1.45,.15,col,.81,0,TAU,28);
        b.cable(x,.26,z,x,altitude-1.6,z,.10,col,.78,yaw);
        if (isPost && f.inWindow(run)) b.ring(x,altitude-1.5,z,2.28,.15,PEARL,.9);
      };
      if (overview) {
        for (const stop of f.stops) beacon(stop,true);
        for (const seg of f.segments) {
          if (seg.start>=f.finish) break;
          const end=f.position(Math.min(seg.end,f.finish));
          b.strip(seg.a.x/scale,seg.a.z/scale,end.x/scale,end.z/scale,altitude,1.55,AMBER,1);
        }
      } else {
        // Only the flight needs airborne lane marks. Draw the visible stretch.
        const first=Math.max(8,8+13*Math.floor((run.distance-30-8)/13));
        for (let at=first;at<Math.min(f.finish+18,run.distance+115);at+=13) {
          const p=f.position(at),q=f.position(at+3);
          b.strip(p.x/scale,p.z/scale,q.x/scale,q.z/scale,altitude-1.8,.24,TEAM[0],.75);
        }
        const stop=f.stops[run.slips.length];
        if (stop && stop.at-run.distance<125) beacon(stop,true);
        for (let i=run.ringIndex;i<f.rings.length && f.rings[i].at-run.distance<115;i++) beacon(f.rings[i],false);
      }
      const x=point.x/scale,z=point.z/scale, bob=this.reducedMotion ? 0 : .075*Math.sin(this.clock*5);
      const root=M.model(x,altitude+bob,z,yaw);
      const bank=this.reducedMotion ? 0 : (run.side*f.lane-run.offset)*.065;
      const c=Math.cos(bank),s=Math.sin(bank);
      const roll=new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]);
      this.drawMesh(d.drone,M.multiply(root,roll));
      const sun=this.environment.sunDirection, ground=.23, shadowOffset=(altitude-ground)/Math.max(.12,sun[1]);
      b.blob(x-sun[0]*shadowOffset,z-sun[2]*shadowOffset,1.24,.85,ground);
      if (run.boosting && !overview) {
        for (const side of [-1,1]) {
          const px=x+Math.cos(yaw)*side*.77,pz=z-Math.sin(yaw)*side*.77;
          b.strip(px,pz,px-Math.sin(yaw)*2.9,pz-Math.cos(yaw)*2.9,altitude,.22,TEAM[0],.75);
        }
      }
      const last=run.slips.at(-1),age=last && run.elapsed-last.time;
      if (last && !overview && age<.85) {
        const stop=f.stops[run.slips.length-1],p=f.position(stop.at,stop.side*f.lane);
        const y=altitude-(altitude-.4)*Math.min(1,(age/.75)**2);
        const px=p.x/scale,pz=p.z/scale,dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);
        b.strip(px-dx*.46,pz-dz*.46,px+dx*.46,pz+dz*.46,y,1.28,PEARL,1);
        for (const side of [-1,1]) {
          b.strip(px-dx*.42+side*dz*.59,pz-dz*.42-side*dx*.59,px+dx*.17,pz+dz*.17,y+.012,.07,AMBER,1);
        }
        b.ring(px,.26,pz,1.4+age*1.5,.16,AMBER,1-age/.85);
      }
      this.drawWater(vp,d.sea,M.unit(eyeVector),0);
      b.draw(this.gl,this.particleProgram,vp);
    }
    preparePilot() {
      const d=this.districtGeometry();
      if (!d.launch) {
        d.launch=upload(this.gl,Slipwake.pilotArt.launch());
        d.quay=upload(this.gl,Slipwake.pilotArt.quay());
      }
      this.lightDistrict(d);
    }
    boatWake(run) {
      const sea=Slipwake.pilotArt.seaY, scale=Slipwake.siteData.metresPerUnit;
      if (this.wakeRun!==run) { this.wakeRun=run; this.wake=[]; this.wakeTime=-1; }
      const wake=this.wake;
      while (wake.length && run.elapsed-wake[0].time>1.65) wake.shift();
      if (this.reducedMotion) { wake.length=0; return; }
      if (run.elapsed-this.wakeTime>=.10 && Math.abs(run.speed)>1) {
        const sign=Math.sign(run.speed), dx=Math.sin(run.yaw), dz=Math.cos(run.yaw);
        wake.push({x:run.x/scale-sign*1.65*dx,z:run.z/scale-sign*1.65*dz,dx,dz,time:run.elapsed,speed:Math.abs(run.speed)});
        this.wakeTime=run.elapsed;
      }
      for (let i=1;i<wake.length;i++) {
        const a=wake[i-1],b=wake[i];
        if (b.time-a.time>.24) continue;
        const age=run.elapsed-a.time, width=.65+age*(.28+.065*a.speed), tail=.65+(run.elapsed-b.time)*(.28+.065*b.speed);
        for (const side of [-1,1]) {
          this.batch.strip(a.x+side*a.dz*width,a.z-side*a.dx*width,b.x+side*b.dz*tail,b.z-side*b.dx*tail,
            sea+.07,.13+.10*age,[.78,.94,.86],Math.max(0,1-age/1.65)*.78);
        }
      }
    }
    renderPilot(run,dt,overview=false,dock=Slipwake.pilot.approach(run),mark=Slipwake.pilot.nextMark(run)) {
      if (!this.district?.launch || !this.district.map) this.preparePilot();
      const d=this.district, art=Slipwake.pilotArt, scale=Slipwake.siteData.metresPerUnit;
      const x=run.x/scale,z=run.z/scale,sea=art.seaY;
      const {width,height}=this.resize(),aspect=width/height;
      const dx=Math.sin(run.yaw), dz=Math.cos(run.yaw);
      const lead=run.speed*.27,look=overview ? [-38,0,1] : [x+lead*dx,sea,z+lead*dz];
      const eyeVector=overview ? [0,320,235] : [0,43,32];
      const eye=look.map((v,i)=>v+eyeVector[i]);
      const half=overview ? Math.max(85,163/aspect) : Math.max(13,9.5/aspect);
      const vp=M.multiply(M.ortho(-half*aspect,half*aspect,-half,half,.3,overview ? 860 : 180),M.lookAt(eye,look,UP));
      this.beginSurface(vp,d.light,d.map,[look[0],look[2],overview ? .09 : .52]);
      this.drawMesh(d.stage,IDENTITY);
      this.drawMesh(d.quay,IDENTITY);
      if (!this.reducedMotion) this.clock+=dt;
      const bob=this.reducedMotion ? 0 : .044*Math.sin(this.clock*2.7);
      this.drawMesh(d.launch,M.model(x,sea+bob,z,run.yaw));
      this.drawWater(vp,d.sea,M.unit(eyeVector),0);
      const sun=this.environment.sunDirection, reach=1.05/Math.max(.12,sun[1]), b=this.batch;
      b.blob(x-sun[0]*reach*.55,z-sun[2]*reach*.55,2.15,.92,sea+.045,dx,dz);
      this.boatWake(run);
      if (overview) {
        for (const stop of Slipwake.pilot.stops) b.ring(stop.target.x/scale,sea+.10,stop.target.z/scale,3.8,.85,AMBER,1);
      } else {
        art.waterMarks(b,run,dock,mark,this.clock);
        if (dock) {
          // A warm reflection directly below the active quayside lamp.
          const sx=dock.stop.x/scale,sz=dock.stop.z/scale;
          for (let i=0;i<5;i++) {
            const n=.30+i*.38,spread=.24+.10*Math.sin(this.clock*2+i);
            const px=sx+dock.stop.nx*n+2.5*dock.stop.tx,pz=sz+dock.stop.nz*n+2.5*dock.stop.tz;
            b.strip(px-spread*dock.stop.tx,pz-spread*dock.stop.tz,px+spread*dock.stop.tx,pz+spread*dock.stop.tz,
              sea+.06,.15,AMBER,.63-i*.09);
          }
        }
      }
      b.draw(this.gl,this.particleProgram,vp);
    }
    drawFreight(cart) {
      const b=this.batch, r=Freight.RULES.radius, t=this.clock;
      this.drawMesh(this.track,IDENTITY);
      this.drawMesh(this.cart,M.model(cart.x,0.03,cart.z));
      b.blob(cart.x,cart.z,1.25,0.83);
      const color=TEAM[cart.owner] || AMBER;
      for (let i=0;i<6;i++) {
        const start=i*TAU/6, tint=cart.contested ? TEAM[i%2] : color;
        b.ring(cart.x,0.12,cart.z,r,0.095,tint,0.94,start+0.05,start+TAU/6-0.05,8);
      }
      if (cart.resetLeft>0) {
        b.ring(0,0.13,0,r,0.075,AMBER,0.85,0,TAU*(1-cart.resetLeft/Freight.RULES.resetTime),36);
      } else if (cart.owner!==null) {
        const direction=cart.owner===0 ? 1 : -1;
        const x=cart.x+direction*(1.25+(t*1.4)%0.55);
        for (const side of [-1,1]) b.strip(x,side*0.25,x+direction*0.26,0,0.14,0.095,color,1);
      }
    }
    drawSupply(match) {
      const drop=match.supply, site=Supply.sites[drop.site], b=this.batch;
      const remaining=Math.max(0,drop.nextAt-match.elapsed);
      const incoming=drop.state==="incoming", r=Supply.RULES.radius;
      const height=incoming ? 4.3*Math.min(1,remaining/Supply.RULES.leadTime) : 0;
      const x=site.x+Math.sin(this.clock*2)*height*0.045, z=site.z;
      this.drawMesh(this.crate,M.model(x,0.045+height,z,0.26));
      b.blob(site.x,z,0.83,0.61);
      for (let i=0;i<4;i++) {
        const angle=i*TAU/4;
        const tint=drop.contested ? TEAM[i%2] : ICE;
        b.ring(site.x,0.105,z,r,0.09,tint,0.95,angle+0.10,angle+TAU/4-0.10,9);
      }
      if (incoming) {
        const phase=(this.clock*1.4)%1;
        const tension=Math.min(0.85,remaining*3);
        for (const side of [-1,1]) {
          b.cable(x+side*0.39,height+0.83,z-side*0.10,site.x,height+1.58,z,0.038,PEARL,tension);
        }
        b.cable(site.x,height+1.58,z,site.x,height+4.3,z,0.031,PEARL,tension);
        b.ring(site.x,0.115,z,r+0.55*(1-phase),0.05,ICE,phase,0,TAU,28);
      } else {
        b.ring(site.x,0.115,z,r-0.14,0.045,PEARL,0.9,0,TAU*remaining/Supply.RULES.window,32);
      }
    }
    drawRelay(match,aim) {
      const core=match.relay, t=this.clock, b=this.batch;
      const carrier=match.actors[core.carrier];
      const bob=0.075*Math.sin(3*t);
      let x=core.x,z=core.z,y=0.87+bob;
      this.drawMesh(this.gates,IDENTITY);
      if (carrier) {
        x-=Math.sin(carrier.yaw)*0.47;
        z-=Math.cos(carrier.yaw)*0.47;
        y=2.13+bob;
        const gate=Relay.gates[1-carrier.team];
        b.ring(gate.x,0.092,gate.z,Relay.RULES.gateRadius+0.13,0.09,AMBER,0.75+0.2*Math.sin(t*5));
        if (carrier.id===0) {
          const dx=gate.x-core.x,dz=gate.z-core.z,n=Math.hypot(dx,dz)||1;
          for (const d of [1.25,1.8,2.35]) {
            const px=core.x+d*dx/n,pz=core.z+d*dz/n;
            for (const s of [-1,1]) b.strip(px,pz,px-(0.26*dx+s*0.21*dz)/n,pz-(0.26*dz-s*0.21*dx)/n,0.10,0.07,AMBER,0.9);
          }
          if (aim) passGuide(b,match.actors,carrier,aim);
        }
      } else if (core.flight) {
        const f=core.flight;
        y=1.0+0.64*Math.sin(Math.PI*f.distance/Relay.RULES.passRange);
        const trail=Math.min(1.1,f.distance);
        b.strip(x,z,x-trail*f.dx,z-trail*f.dz,y,0.16,AMBER,0.69);
        b.blob(x,z,0.42,0.30);
      } else {
        b.blob(x+0.12,z,0.62,0.43);
        b.ring(x,0.078,z,Relay.RULES.pickupRadius,0.06,AMBER,core.lock>0 ? 0.35 : 0.9);
        for (let i=0;i<3;i++) {
          const start=-t+i*TAU/3;
          b.ring(x,0.12,z,0.76,0.11,PEARL,0.78,start,start+0.59,7);
        }
      }
      this.drawMesh(this.core,M.model(x,y,z,t*1.4));
    }
    render(match,effects,dt,aim,passAim) {
      const gl=this.gl,player=match.actors[0],frozen=match.phase==="paused" || match.phase==="ended";
      if (!frozen && !this.reducedMotion) this.clock+=dt;
      this.camera(match.phase==="ready" ? 0 : player.x,match.phase==="ready" ? 0 : player.z,frozen ? 0 : dt);
      const environment=this.environment;
      this.beginSurface(this.vp,this.light,this.map,[0,0,1]);
      this.drawMesh(this.stage,IDENTITY);
      const b=this.batch;
      if (match.supply.state!=="waiting") this.drawSupply(match);
      if (match.relay) this.drawRelay(match,passAim);
      if (match.freight) this.drawFreight(match.freight);
      if (match.signal) {
        this.drawMesh(this.pads,IDENTITY);
        drawStation(b,match.signal,this.clock);
      }
      drawOrders(b,match,this.clock);
      for (const a of match.actors) {
        if (a.hp<=0) continue;
        const rig=this.rigs[a.id],t=this.clock,s=1.09;
        const bob=this.reducedMotion ? 0 : 0.019*Math.sin(t*2.7+a.id)+Math.min(a.speed,4)*0.013*Math.abs(Math.cos(a.stride));
        const root=M.model(a.x,bob,a.z,a.yaw,s,s,s);
        const flash=a.hpFlash>0 ? 0.5*(a.hpFlash/0.16) : 0;
        this.drawMesh(rig.body,root,flash);
        for (const side of [-1,1]) {
          const motion=Math.sin(a.stride)*Math.min(a.speed/3,1)*side;
          this.drawMesh(rig.leg,M.multiply(root,M.model(side*0.212,Math.max(0,motion)*0.085,motion*0.17)),flash);
        }
        this.drawMesh(rig.gun,M.multiply(root,M.model(0,0,-a.recoil*0.105)),flash);
        b.runnerShadow(a.x,a.z,environment.sunDirection);
        const color=TEAM[a.team];
        if (a.vaneLeft>0) {
          for (let i=0;i<3;i++) {
            const start=t*12+i*TAU/3;
            b.ring(a.x,0.93,a.z,0.91,0.15,VIOLET,0.94,start,start+1.55,9);
            b.ring(a.x,1.01,a.z,0.96,0.05,PEARL,0.94,start+1.15,start+1.55,4);
          }
        }
        if (a.boostLeft>0) {
          const dx=Math.sin(a.yaw), dz=Math.cos(a.yaw);
          for (const side of [-1,1]) {
            const x=a.x+side*dz*0.31, z=a.z-side*dx*0.31;
            b.strip(x,z,x-dx*0.9,z-dz*0.9,0.24,0.09,ICE,Math.min(0.8,a.boostLeft*2));
          }
        }
        // The pads reach y=0.091; identity rings must sit above them rather than
        // disappear exactly when a runner stands on the active objective.
        b.ring(a.x,0.125,a.z,a.id===0 ? 0.92 : 0.74,a.id===0 ? 0.10 : 0.058,color,a.id===0 ? 0.98 : 0.83,0,TAU,32);
        if (a.id===0) {
          const dx=Math.sin(a.yaw),dz=Math.cos(a.yaw);
          for (const side of [-1,1]) b.strip(a.x+dx*1.30,a.z+dz*1.30,a.x+dx*1.01+side*dz*0.17,a.z+dz*1.01-side*dx*0.17,0.13,0.065,AMBER,0.96);
        }
        if (a.id===0 || a.shield>0) {
          for (let i=0;i<3;i++) {
            const start=t*0.55+i*TAU/3;
            b.ring(a.x,0.13,a.z,1.08,0.075,a.shield>0 ? PEARL : AMBER,0.96,start,start+0.47,5);
          }
        }
      }
      // Fill the opaque depth buffer first so covered water pixels can skip the wave shader.
      this.drawWater(this.vp,this.sea,ARENA_EYE,1);
      if (aim && player.hp>0 && match.phase==="playing") {
        if (match.relay?.carrier!==player.id) shotGuide(b,player,aim,this.clock);
      }
      for (const shot of match.shots) {
        const dx=Math.sin(shot.yaw),dz=Math.cos(shot.yaw),x=shot.x,z=shot.z;
        const color=shot.returned ? VIOLET : shot.bank ? AMBER : TEAM[shot.team];
        b.strip(x,z,x-dx*0.86,z-dz*0.86,1.08,0.28,color,shot.returned || shot.bank ? 0.9 : 0.58);
        b.strip(x,z,x-dx*0.61,z-dz*0.61,1.09,0.105,PEARL,1);
      }
      for (const flash of effects.flashes || []) {
        const fade=1-flash.age/flash.life, dx=Math.sin(flash.yaw),dz=Math.cos(flash.yaw);
        b.strip(flash.x-dx*0.10,flash.z-dz*0.10,flash.x+dx*0.50*fade,flash.z+dz*0.50*fade,1.10,0.18*fade,PEARL,fade);
        b.strip(flash.x-dz*0.21*fade,flash.z+dx*0.21*fade,flash.x+dz*0.21*fade,flash.z-dx*0.21*fade,1.11,0.07,flash.gold ? AMBER : TEAM[flash.team],fade*0.85);
      }
      for (const ring of effects.rings) {
        const t=ring.age/ring.life,rad=0.42+(ring.end-0.42)*(1-(1-t)*(1-t));
        b.ring(ring.x,ring.signal ? 0.18 : 0.16,ring.z,rad,0.15*(1-t)+0.025,ring.signal ? VIOLET : ring.gold ? AMBER : TEAM[ring.team],1-t);
      }
      for (const tether of effects.tethers) {
        const fade=1-tether.age/tether.life;
        b.strip(tether.x,tether.z,tether.toX,tether.toZ,1.06,0.16,TEAM[0],fade*0.65);
        b.strip(tether.x,tether.z,tether.toX,tether.toZ,1.07,0.048,PEARL,fade);
      }
      const right=[Math.cos(YAW),0,-Math.sin(YAW)],up=[-Math.sin(YAW)*Math.sin(PITCH),Math.cos(PITCH),-Math.cos(YAW)*Math.sin(PITCH)];
      for (const q of effects.bits) {
        const fade=1-q.age/q.life,col=q.white ? PEARL : q.signal ? VIOLET : q.gold ? AMBER : TEAM[q.team],r=q.size*(0.5+0.5*fade);
        const pt=(u,v)=>b.point(q.x+(right[0]*u+up[0]*v)*r,q.y+up[1]*v*r,q.z+(right[2]*u+up[2]*v)*r,col,fade);
        pt(0,1.5);pt(1,0);pt(0,-1.5);pt(0,1.5);pt(0,-1.5);pt(-1,0);
      }
      b.draw(gl,this.particleProgram,this.vp);
    }
  }
  // Render the HUD portrait once from the very same rig as the player's model.
  function portrait(destination) {
    const image=destination.getContext("2d");
    if (!image) return;
    const canvas=document.createElement("canvas");
    const gl=context(canvas,true);
    if (!gl) return;
    const vs=`attribute vec3 aPosition,aColor,aNormal;attribute float aGlow;uniform mat4 uVP;
      varying mediump vec3 vColor;void main(){float n=max(dot(aNormal,normalize(vec3(-.6,1.,.9))),0.);
      vColor=aColor*(.68+.53*n)+aColor*aGlow*.15;gl_Position=uVP*vec4(aPosition,1.);}`;
    const fs=precision+`varying mediump vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.);}`;
    const p=program(gl,vs,fs,"uVP");canvas.width=192;canvas.height=186;
    gl.viewport(0,0,192,186);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.useProgram(p.program);
    const view=M.lookAt([1.76,2.38,3.8],[0,1.34,0]);
    gl.uniformMatrix4fv(p.uVP,false,M.multiply(M.ortho(-0.88,0.88,-0.85,0.85,0.1,12),view));
    const rig=makeRig(gl,0,0);
    for (const mesh of [rig.body,rig.gun]) { bind(gl,mesh);gl.drawArrays(gl.TRIANGLES,0,mesh.count); }
    // A 2D copy survives browser WebGL drawing-buffer clears.
    destination.width=192;destination.height=186;
    image.drawImage(canvas,0,0);
    for (const part of Object.values(rig)) gl.deleteBuffer(part.buffer);
    gl.deleteProgram(p.program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  Slipwake.view={Renderer,portrait,YAW,traceAim};
})();
