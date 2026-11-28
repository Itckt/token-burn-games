(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = node
    ? factory(require("./math.js"), require("./mesh.js"), require("./track.js"), require("./camera.js"), require("./picking.js"), require("./district-mesh.js"))
    : factory(root.FoundryMath, root.FoundryMesh, root.FoundryTrack, root.FoundryCamera, root.FoundryPicking, root.FoundryDistrictMesh);
  if (node) module.exports = api;
  else root.FoundryRender = api;
})(globalThis, function (M, G, T, C, Picking, District) {
  "use strict";
  const LIGHT=M.unit([-0.58,1.10,0.52]);
  const FINISHES = [
    {name: "Persimmon", label: "燈籠紅", hex: "d9582d"}, {name: "Jade", label: "天星綠", hex: "318c83"},
    {name: "Egg tart", label: "蛋撻金", hex: "e6ae30"}, {name: "Harbour blue", label: "維港藍", hex: "6287a4"},
    {name: "Porcelain", label: "瓷磚白", hex: "e8dbbe"}
  ];
  const COLORS = FINISHES.map(finish => G.color(finish.hex));
  const CITY_KIND = {pavement:4,solid:4,road:5,window:6,emissive:7,awning:8,marking:4};
  const DEFAULT_ATMOSPHERE = {light:LIGHT,ambient:0.54,direct:0.96,shadow:0.65,
    fog:{color:[0.76,0.81,0.80],density:0.0025},sky:[0.76,0.81,0.80],
    sunColor:[1,0.96,0.88],wetness:0,night:false};
  const validVector = value => Array.isArray(value) && value.length===3 && value.every(Number.isFinite);
  function atmosphereSettings(settings) {
    const source=settings || {}, fallback=DEFAULT_ATMOSPHERE;
    const number=(key,min,max)=>Number.isFinite(source[key]) ? M.clamp(source[key],min,max) : fallback[key];
    const rgb=(value,otherwise)=>validVector(value) ? value.map(v=>M.clamp(v,0,1)) : otherwise.slice();
    return {light:validVector(source.light) && M.length(source.light)>0.001 ? M.unit(source.light) : LIGHT.slice(),
      ambient:number("ambient",0,2),direct:number("direct",0,2),shadow:number("shadow",0,1),
      sky:rgb(source.sky,fallback.sky),sunColor:rgb(source.sunColor,fallback.sunColor),
      fog:{color:rgb(source.fog?.color,fallback.fog.color),
        density:Number.isFinite(source.fog?.density) ? M.clamp(source.fog.density,0,1) : fallback.fog.density},
      wetness:number("wetness",0,1),night:source.night===true};
  }
  const vertex=`
    attribute vec3 aPos, aNormal, aColor;
    uniform mat4 uVP, uModel, uLightVP;
    varying vec3 vWorld, vNormal, vLocal, vColor;
    varying vec4 vShadow;
    void main() {
      vec4 world=uModel*vec4(aPos,1.0);
      vWorld=world.xyz; vNormal=mat3(uModel)*aNormal; vLocal=aNormal; vColor=aColor;
      vShadow=uLightVP*world; gl_Position=uVP*world;
    }`;
  function fragment(derivatives) {
    const header=derivatives ? "#extension GL_OES_standard_derivatives : enable\n" : "";
    return header+`
    precision highp float;
    varying vec3 vWorld, vNormal, vLocal, vColor;
    varying vec4 vShadow;
    uniform vec3 uLight, uEyeDir, uTint, uSunColor, uFogColor, uFocus;
    uniform vec2 uSize;
    uniform float uKind, uShadowOn, uTexel, uPixel, uEnvironment, uAmbient, uDirect;
    uniform float uFogDensity, uWetness, uNight, uShadowStrength;
    uniform float uPost, uGateLight, uMetresPerUnit, uCollection, uBagLight;
    uniform vec3 uPostBall, uGatePosition;
    uniform sampler2D uShadow;
    float visibility(vec3 n) {
      if (uShadowOn<0.5) return 1.0;
      vec3 p=vShadow.xyz/vShadow.w*0.5+0.5;
      if (p.x<0.0 || p.y<0.0 || p.x>1.0 || p.y>1.0 || p.z>=1.0) return 1.0;
      float bias=0.00020+0.00050*(1.0-max(dot(n,uLight),0.0));
      float total=0.0;
      for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) {
        vec2 depth=texture2D(uShadow,p.xy+vec2(float(x),float(y))*uTexel*1.35).rg;
        total+=step(p.z-bias,depth.x+depth.y/255.0);
      }
      return total/9.0;
    }
    float grid(vec2 uv, vec2 fw) {
      vec2 dist=abs(fract(uv+0.5)-0.5)/max(fw,vec2(0.0001));
      return 1.0-smoothstep(0.10,1.0,min(dist.x,dist.y));
    }
    void main() {
      vec3 n=normalize(vNormal);
      if (uPost>0.5 && uKind>=4.0) {
        // An orthographic sightline cutout only opens in scenery between the
        // player and the marble. Buildings behind the rail keep their roofs.
        vec3 delta=vWorld-uPostBall;
        float depth=dot(delta,uEyeDir);
        float rim=length(delta-depth*uEyeDir);
        if (depth>0.7 && rim<1.85) {
          if (rim<1.35 || mod(floor(gl_FragCoord.x)+2.0*floor(gl_FragCoord.y),4.0)>1.0) discard;
        }
      }
      float sun=visibility(n);
      vec3 rgb;
      if (uKind>0.5 && uKind<1.5) {
        vec2 uv=vWorld.xz;
        vec2 fw=`+(derivatives ? "fwidth(uv)" : "vec2(uPixel*1.55)")+`;
        float minor=grid(uv,fw);
        float major=grid(uv/5.0,fw/5.0);
        vec2 screen=gl_FragCoord.xy/uSize;
        float vignette=smoothstep(0.15,0.88,length((screen-0.53)*vec2(0.92,1.0)));
        rgb=mix(vec3(0.974,0.954,0.890),vec3(0.837,0.886,0.832),vignette);
        float ink=(minor*0.117+major*0.102)*(0.96-0.34*screen.y);
        rgb=mix(rgb,vec3(0.43,0.50,0.43),ink);
        vec2 ruler=abs(fract(uv/5.0+0.5)-0.5)*5.0;
        float crossMark=(1.0-smoothstep(0.015,0.05+uPixel,min(ruler.x,ruler.y)))*
          (1.0-smoothstep(0.12,0.22+uPixel,max(ruler.x,ruler.y)));
        rgb=mix(rgb,vec3(0.52,0.50,0.38),crossMark*0.48);
        rgb*=mix(vec3(0.77,0.80,0.75),vec3(1.0),sun);
        float grain=fract(sin(dot(mod(gl_FragCoord.xy,64.0),vec2(12.9898,78.233)))*3758.5453);
        rgb+=(grain-0.5)*0.007;
      } else if (uKind>2.5 && uKind<3.5) {
        // Screen-door transparency keeps the reference marble order independent.
        vec2 pixel=floor(gl_FragCoord.xy);
        if (mod(pixel.x+2.0*pixel.y,4.0)>1.0) discard;
        float edge=1.0-max(dot(n,uEyeDir),0.0);
        float band=smoothstep(0.10,0.15,abs(vLocal.y));
        rgb=mix(vec3(0.13,0.48,0.56),vec3(0.82,1.0,0.88),max(1.0-band,edge*edge));
      } else {
        vec3 base=vColor;
        if (uKind>7.5) {
          vec2 selvedge=normalize(vec2(-n.z,n.x));
          float stripe=dot(vWorld.xz,selvedge)*uMetresPerUnit;
          float ink=smoothstep(-0.12,0.12,sin(6.28318*stripe));
          // Subpixel stripes converge to their mean colour in the district overview.
          ink=mix(ink,0.5,smoothstep(0.12,0.65,uPixel*uMetresPerUnit));
          base=mix(base,vec3(0.91,0.89,0.78),ink);
        }
        if (uKind < -0.5) base=mix(base,vec3(1.0,0.80,0.39),0.68);
        bool ball=uKind>1.5 && uKind<2.5;
        if (ball) {
          vec3 q=normalize(vLocal);
          float band=abs(q.y+0.38*q.x+0.19*sin(q.z*3.2));
          float stripe=1.0-smoothstep(0.11,0.15,band);
          float hairline=1.0-smoothstep(0.018,0.037,abs(band-0.218));
          float ink=1.0-smoothstep(0.009,0.025,abs(band-0.168));
          base=mix(uTint,vec3(0.99,0.951,0.812),max(stripe*0.97,hairline*0.86));
          base=mix(base,uTint*0.48,ink*0.60);
        }
        float diff=max(dot(n,uLight),0.0);
        float sky=n.y*0.5+0.5;
        float shine=pow(max(dot(n,normalize(uLight+uEyeDir)),0.0),ball ? 56.0 : 45.0);
        rgb=base*(0.53+0.34*sky+0.23*diff*sun);
        rgb*=mix(vec3(0.80,0.85,0.81),vec3(1.0),sun);
        rgb+=vec3(1.0,0.95,0.81)*shine*(ball ? 0.77 : 0.095)*sun;
        if (uEnvironment>0.5) {
          // District geometry uses directional facade shading. Only the
          // existing track/marble shadow map participates in dynamic shadows.
          float shade=mix(1.0,sun,uShadowStrength);
          rgb=base*(uAmbient*(0.68+0.32*sky)+uDirect*0.68*diff*shade)*uSunColor;
          rgb+=uSunColor*shine*(ball ? 0.65 : 0.055)*uDirect*shade;
          if (uKind>4.5 && uKind<5.5) {
            float wetShine=pow(max(dot(n,normalize(uLight+uEyeDir)),0.0),72.0);
            float patches=0.5+0.5*sin(vWorld.x*3.7+sin(vWorld.z*4.1))*sin(vWorld.z*2.9);
            rgb=mix(rgb,rgb*0.64+uFogColor*wetShine*0.42,uWetness*(0.60+0.40*patches));
          }
          if (uKind>5.5 && uKind<6.5) {
            float lit=step(0.23,vColor.r);
            vec3 lamp=mix(vec3(0.075,0.15,0.21),vec3(1.0,0.75,0.43),lit);
            lamp+=vec3(0.15,0.30,0.31)*step(0.155,vColor.r)*(1.0-lit);
            rgb=mix(rgb,lamp,uNight*0.88);
          }
          if (uKind>6.5 && uKind<7.5) rgb=mix(rgb,base*1.22+vec3(0.055,0.036,0.02),uNight*0.88);
          if (uKind==0.0 && vColor.g>0.97 && vColor.r<0.46 && vColor.b>0.7) {
            rgb=mix(rgb,vec3(0.47,1.0,0.81),0.78);
          }
          if (uGateLight>0.0) {
            vec3 toGate=vWorld-uGatePosition;
            float lamp=max(0.0,1.0-dot(toGate,toGate)*0.043);
            rgb+=mix(vec3(0.32,0.18,0.055),vec3(0.08,0.45,0.29),uGateLight)*lamp*lamp;
          }
          if (uCollection>0.5 && uKind==0.0 && vColor.r>0.97 && vColor.g>0.63 && vColor.b<0.32)
            rgb=mix(rgb,vec3(1.0,0.73,0.25),0.86);
          if (uCollection>0.5 && uPost>0.5) {
            vec3 delta=vWorld-uPostBall;
            float pool=max(0.0,1.0-dot(delta,delta)*0.13);
            rgb+=mix(vec3(0.13,0.23,0.24),vec3(0.55,0.40,0.12),uBagLight)*pool*pool;
          }
          if (ball && uPost>0.5) rgb=max(rgb,base*(0.49+0.20*sky));
        }
        if (ball) {
          float rim=pow(1.0-max(dot(n,uEyeDir),0.0),3.0);
          rgb+=rim*vec3(0.20,0.23,0.20);
          rgb+=vec3(0.12)*pow(max(dot(n,normalize(vec3(-0.65,0.63,0.45))),0.0),18.0);
        }
      }
      if (uEnvironment>0.5) {
        float haze=1.0-exp(-length(vWorld-uFocus)*uFogDensity);
        rgb=mix(rgb,uFogColor,clamp(haze,0.0,0.80));
      }
      gl_FragColor=vec4(rgb,1.0);
    }`;
  }
  const depthVS=`attribute vec3 aPos; uniform mat4 uVP,uModel;
    void main(){gl_Position=uVP*uModel*vec4(aPos,1.0);}`;
  const depthFS=`precision highp float;
    void main(){vec2 d=fract(gl_FragCoord.z*vec2(1.0,255.0));d.x-=d.y/255.0;gl_FragColor=vec4(d,0.0,1.0);}`;
  function program(gl,vs,fs,names) {
    const out=gl.createProgram();
    try {
      for (const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
        const shader=gl.createShader(kind);
        try {
          gl.shaderSource(shader,source); gl.compileShader(shader);
          if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
          gl.attachShader(out,shader);
        } finally { gl.deleteShader(shader); }
      }
      for (const [i,name] of ["aPos","aNormal","aColor"].entries()) gl.bindAttribLocation(out,i,name);
      gl.linkProgram(out);
      if (!gl.getProgramParameter(out,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(out));
      const locations={program:out};
      for (const name of names.split(" ")) locations[name]=gl.getUniformLocation(out,name);
      return locations;
    } catch (error) {
      gl.deleteProgram(out);
      throw error;
    }
  }
  class Renderer {
    constructor(canvas) {
      const gl=canvas.getContext("webgl",{alpha:false,antialias:true,depth:true,stencil:false,powerPreference:"high-performance"});
      if (!gl || gl.isContextLost()) throw new Error("WebGL is unavailable");
      this.canvas=canvas; this.gl=gl; this.identity=M.identity();
      const high = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      const precision = high && high.precision ? "highp" : "mediump";
      const litVS = vertex.replace(/varying /g, "varying " + precision + " ");
      const litFS = fragment(!!gl.getExtension("OES_standard_derivatives")).replace("precision highp", "precision " + precision);
      this.lit=program(gl,litVS,litFS,
        "uVP uModel uLightVP uLight uEyeDir uTint uSize uKind uShadowOn uTexel uPixel uShadow " +
        "uEnvironment uAmbient uDirect uSunColor uFogColor uFocus uFogDensity uWetness uNight uShadowStrength "+
        "uPost uGateLight uPostBall uGatePosition uMetresPerUnit uCollection uBagLight");
      try {
        this.depth=program(gl,depthVS,depthFS.replace("precision highp", "precision " + precision),"uVP uModel");
      } catch (error) {
        gl.deleteProgram(this.lit.program);
        throw error;
      }
      this.floor=this.upload(G.ground()); this.sphere=this.upload(G.sphere());
      this.parts=[]; this.lightVP=this.identity; this.dirty=true; this.lastShadow=0; this.wasMoving=false;
      this.environmentData=null; this.environmentParts=[]; this.environmentStats=null;
      this.atmosphereSettings=atmosphereSettings(null); this.currentCourse=null;
      this.shadowSize=Math.min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
      this.shadowBuffer=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowBuffer);
      this.shadowTexture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,this.shadowSize,this.shadowSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.shadowTexture,0);
      this.depthBuffer=gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER,this.depthBuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,this.shadowSize,this.shadowSize);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.depthBuffer);
      this.shadows=precision === "highp" && gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.DITHER); // Packed shadow depths must survive the colour write exactly.
      gl.enableVertexAttribArray(0);
    }
    upload(mesh) {
      const gl=this.gl, v=gl.createBuffer(), i=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,v); gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
      return {v,i,count:mesh.indices.length};
    }
    release(mesh) { this.gl.deleteBuffer(mesh.v); this.gl.deleteBuffer(mesh.i); }
    draw(mesh,lit,view=null) {
      const gl=this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.v);
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,36,0);
      if (lit) {
        gl.vertexAttribPointer(1,3,gl.FLOAT,false,36,12);
        gl.vertexAttribPointer(2,3,gl.FLOAT,false,36,24);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.i);
      if (!view || !mesh.ranges) {
        gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
        return;
      }
      let first=0, count=0;
      for (const range of mesh.ranges) {
        if (visibleRange(range,view)) {
          if (!count) first=range.first;
          count+=range.count;
        } else if (count) {
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,first*2);
          count=0;
        }
      }
      if (count) gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,first*2);
    }
    course(course) {
      for (const part of this.parts) this.release(part);
      this.pickMeshes=course.sections.map(section=>Picking.pickMesh(G.sectionMesh(section)));
      this.parts=this.pickMeshes.map(mesh=>({...this.upload(mesh),
        center:M.mul(M.add(mesh.min,mesh.max),0.5),extent:M.mul(M.sub(mesh.max,mesh.min),0.5)}));
      this.currentCourse=course;
      this.updateLight();
      this.dirty=true;
    }
    updateLight() {
      if (!this.currentCourse) return;
      const course=this.currentCourse, light=this.environmentData ? this.atmosphereSettings.light : LIGHT;
      const yaw=Math.atan2(light[0],light[2]), pitch=Math.asin(M.clamp(light[1],-1,1));
      const f=C.framing(C.cloud(course),yaw,pitch,100,100);
      this.lightVP=C.matrices(f.target,yaw,pitch,f.half*1.18+1,1,M.length(M.sub(course.bounds.max,course.bounds.min))).vp;
      this.dirty=true;
    }
    setEnvironment(scene) {
      if (scene===this.environmentData) return this.environmentStats;
      const built=scene ? District.build(scene) : null, uploaded=[];
      try {
        if (built) for (const chunk of built.chunks) uploaded.push({...this.upload(chunk),ranges:chunk.ranges,kind:CITY_KIND[chunk.material] || 4,
          receiveShadow:["pavement","road","marking"].includes(chunk.material)});
      } catch (error) {
        for (const mesh of uploaded) this.release(mesh);
        throw error;
      }
      for (const mesh of this.environmentParts) this.release(mesh);
      this.environmentParts=uploaded; this.environmentData=scene || null;
      this.environmentStats=built?.stats || null;
      this.updateLight();
      this.dirty=true;
      return this.environmentStats;
    }
    setAtmosphere(settings) {
      this.atmosphereSettings=atmosphereSettings(settings);
      if (this.environmentData) this.updateLight();
    }
    pick(view, x, y) {
      return Picking.nearestSection(this.pickMeshes, Picking.viewRay(view, x, y));
    }
    lighting(camera,shadows,environment=Boolean(this.environmentData),post=null,focus=post?.ball.p) {
      const gl=this.gl, s=this.lit;
      gl.useProgram(s.program); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
      gl.uniformMatrix4fv(s.uVP,false,camera.vp); gl.uniformMatrix4fv(s.uLightVP,false,this.lightVP);
      const atmosphere=this.atmosphereSettings;
      gl.uniformMatrix4fv(s.uModel,false,this.identity); gl.uniform3fv(s.uLight,environment ? atmosphere.light : LIGHT);
      gl.uniform3fv(s.uEyeDir,camera.out); gl.uniform2f(s.uSize,this.canvas.width,this.canvas.height);
      gl.uniform1f(s.uPixel,camera.half*2/this.canvas.height); gl.uniform1f(s.uTexel,1/this.shadowSize);
      gl.uniform1f(s.uShadowOn,shadows ? 1 : 0);
      gl.uniform1f(s.uEnvironment,environment ? 1 : 0);
      gl.uniform1f(s.uMetresPerUnit,environment ? this.environmentData.metresPerUnit || 1 : 1);
      gl.uniform1f(s.uCollection,environment && this.currentCourse?.collection ? 1 : 0);
      gl.uniform1f(s.uPost,focus ? 1 : 0);
      const mark=post?.route?.collection && post.marks.at(-1);
      const afterPickup=mark?.collected ? Math.max(0,1-(post.ball.run.time-mark.time)/0.8) : 0;
      gl.uniform1f(s.uBagLight,afterPickup);
      const signal=post?.route?.collection ? (post.dwell>0 ? 1 : post.brakeNow ? 0.5 : 0.2) : (post?.inWindow ? 1 : 0.2);
      gl.uniform1f(s.uGateLight,post?.next ? signal : 0);
      gl.uniform3fv(s.uPostBall,focus || camera.target);
      gl.uniform3fv(s.uGatePosition,post?.next?.frame.p || camera.target);
      gl.uniform1f(s.uAmbient,atmosphere.ambient); gl.uniform1f(s.uDirect,atmosphere.direct);
      gl.uniform3fv(s.uSunColor,atmosphere.sunColor); gl.uniform3fv(s.uFogColor,atmosphere.fog.color);
      gl.uniform3fv(s.uFocus,camera.target);
      gl.uniform1f(s.uFogDensity,atmosphere.fog.density); gl.uniform1f(s.uWetness,atmosphere.wetness);
      gl.uniform1f(s.uNight,atmosphere.night ? 1 : 0); gl.uniform1f(s.uShadowStrength,atmosphere.shadow);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture); gl.uniform1i(s.uShadow,0);
    }
    previews(cards) {
      const gl=this.gl, w=300,h=150;
      this.canvas.width=w; this.canvas.height=h; gl.viewport(0,0,w,h);
      for (const card of cards) {
        const type=card.dataset.piece;
        const section=T.piece(type,{p:[0,4,0],yaw:0});
        const geometry=G.sectionMesh(section,true), points=[];
        for (let i=0;i<geometry.vertices.length;i+=9) points.push(geometry.vertices.subarray(i,i+3));
        const yaw=type==="loop" ? 0.47 : 0.68, pitch=type==="loop" ? 0.32 : 0.55;
        const f=C.framing(points,yaw,pitch,w,h,10,6,25);
        const camera=C.matrices(f.target,yaw,pitch,f.half*1.07,w/h,12);
        gl.clearColor(0.946,0.946,0.918,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        this.lighting(camera,false,false); gl.uniform1f(this.lit.uKind,0);
        const mesh=this.upload(geometry); this.draw(mesh,true); this.release(mesh);
        const dest=card.querySelector("canvas");
        dest.width=w; dest.height=h;
        const context=dest.getContext("2d");
        if (context) context.drawImage(this.canvas,0,0);
      }
    }
    render(camera,balls,now,moving,ghost = null,selectedSection = -1,post = null,focus=post?.ball.p) {
      const gl=this.gl, s=this.lit, d=this.depth;
      const marbles=balls.map(b=>({model:M.modelMatrix(b.p,T.RADIUS,b.q),color:COLORS[b.color] || COLORS[0]}));
      // A final update is needed even when the last movement happens inside
      // the 32 ms cache window; otherwise a resting marble keeps an old shadow.
      const shadowOn=this.shadows && (!this.environmentData || this.atmosphereSettings.shadow>0.001);
      if (shadowOn && (this.dirty || moving && now-this.lastShadow>32 || this.wasMoving && !moving)) {
        gl.bindTexture(gl.TEXTURE_2D,null); gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowBuffer);
        gl.viewport(0,0,this.shadowSize,this.shadowSize);
        gl.clearColor(1,1,1,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.useProgram(d.program); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
        gl.uniformMatrix4fv(d.uVP,false,this.lightVP); gl.uniformMatrix4fv(d.uModel,false,this.identity);
        for (const mesh of this.parts) this.draw(mesh,false);
        for (const b of marbles) { gl.uniformMatrix4fv(d.uModel,false,b.model); this.draw(this.sphere,false); }
        gl.bindFramebuffer(gl.FRAMEBUFFER,null); this.dirty=false; this.lastShadow=now;
      }
      this.wasMoving=Boolean(moving);
      gl.viewport(0,0,this.canvas.width,this.canvas.height);
      if (this.environmentData) gl.clearColor(...this.atmosphereSettings.sky,1);
      else gl.clearColor(0.926,0.932,0.893,1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const closeView=this.environmentData && camera.half*2*this.environmentData.metresPerUnit < 220 ? camera : null;
      if (this.environmentData) {
        this.lighting(camera,false,true,post,focus);
        for (const mesh of this.environmentParts) {
          gl.uniform1f(s.uShadowOn,shadowOn && mesh.receiveShadow ? 1 : 0);
          gl.uniform1f(s.uKind,mesh.kind); this.draw(mesh,true,closeView);
        }
      }
      this.lighting(camera,shadowOn,Boolean(this.environmentData),post,focus);
      if (!this.environmentData) { gl.uniform1f(s.uKind,1); this.draw(this.floor,true); }
      gl.uniform1f(s.uKind,0);
      for (let i=0; i<this.parts.length; i++) {
        if (closeView && !visibleRange(this.parts[i],closeView)) continue;
        if (i === selectedSection) gl.uniform1f(s.uKind,-1);
        this.draw(this.parts[i],true);
        if (i === selectedSection) gl.uniform1f(s.uKind,0);
      }
      gl.uniform1f(s.uKind,2);
      for (const b of marbles) {
        gl.uniform3fv(s.uTint,b.color); gl.uniformMatrix4fv(s.uModel,false,b.model); this.draw(this.sphere,true);
      }
      if (ghost) {
        gl.uniform1f(s.uKind,3);
        gl.uniformMatrix4fv(s.uModel,false,M.modelMatrix(ghost,T.RADIUS));
        this.draw(this.sphere,true);
      }
    }
  }
  function visibleRange(range,view) {
    if (!range.center) return true;
    const from=M.sub(range.center,view.target), e=range.extent;
    const intersects=(axis,half)=>Math.abs(M.dot(from,axis)) <= half+
      e[0]*Math.abs(axis[0])+e[1]*Math.abs(axis[1])+e[2]*Math.abs(axis[2])+0.001;
    return intersects(view.right,view.half*view.aspect) && intersects(view.up,view.half);
  }
  return {Renderer, FINISHES, visibleRange};
});
