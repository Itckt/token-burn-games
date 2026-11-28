(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const world = common ? require("./harbour-world.js") : root.Isobar.harbourWorld;
  const mesh = common ? require("./harbour-mesh.js") : root.Isobar.harbourMesh;
  const voyage = common ? require("./harbour-voyage.js") : root.Isobar.harbourVoyage;
  const math = common ? require("./math.js") : root.Isobar.math;
  const graphics = common ? require("./renderer.js") : root.Isobar.renderer;
  const shader = {
    vertex: `
      attribute vec3 aPosition, aNormal, aColor;
      attribute float aMaterial;
      uniform mat4 uVP;
      uniform vec3 uOffset;
      uniform vec2 uRotation;
      uniform float uMirror;
      varying mediump vec3 vWorld, vColor, vNormal;
      varying mediump float vMaterial, vDepth, vMirror;
      void main(){
        mat2 rotate = mat2(uRotation.x, uRotation.y, -uRotation.y, uRotation.x);
        vec3 p = aPosition;
        p.xz = rotate * p.xz;
        p += uOffset;
        p.y *= uMirror;
        vWorld = p;
        vColor = aColor;
        vNormal = vec3(0.0, aNormal.y, 0.0);
        vNormal.xz = rotate * aNormal.xz;
        vMaterial = aMaterial;
        gl_Position = uVP * vec4(p, 1.0);
        vDepth = gl_Position.w;
        vMirror = uMirror;
      }`,
    fragment: `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying mediump vec3 vWorld, vColor, vNormal;
      varying mediump float vMaterial, vDepth, vMirror;
      uniform float uTime, uWeather, uSpeed;
      uniform vec3 uBoat, uTarget, uAccent;
      void main(){
        vec3 haze = mix(vec3(.85,.79,.68), vec3(.57,.68,.70), uWeather);
        vec3 color = vColor;
        float alpha = 1.0;
        float fog = smoothstep(170.0,1780.0,vDepth);
        if(vMaterial > 1.5 && vMaterial < 2.5){
          vec2 p = vWorld.xz;
          float chop = sin(p.x*.105 + p.y*.34 + sin(p.x*.17-uTime*.86) + uTime*1.9);
          float swell = sin(p.y*.14 - p.x*.024 + uTime*.87 + .72*sin(p.x*.052));
          float glint = smoothstep(1.16,1.82,chop + .88*swell);
          color = mix(vec3(.085,.335,.365), vec3(.30,.58,.58), .5 + .5*swell);
          float shine = .35 + .65*exp(-abs(p.x - (uBoat.x + 115.0) - .29*(uBoat.y-p.y))*.008);
          color += glint * shine * mix(vec3(.68,.50,.27),vec3(.40,.52,.55),uWeather);
          vec2 d = p - uBoat.xy;
          vec2 forward = vec2(sin(uBoat.z),-cos(uBoat.z));
          float stern = -dot(d,forward);
          float across = abs(dot(d,vec2(-forward.y, forward.x)));
          float wake = (1.0-smoothstep(.45,1.75,abs(across-1.7-stern*.19))) +
                       .52*(1.0-smoothstep(0.0,1.0+max(stern,0.0)*.10,across));
          wake *= step(4.0,stern)*(1.0-smoothstep(7.0,43.0,stern))*min(1.0,uSpeed*.18)*(.72+.25*chop);
          color = mix(color,vec3(.88,.93,.80),clamp(wake,0.0,1.0));
          vec2 toMark = p-uTarget.xy;
          float range = length(toMark);
          float ring = 1.0-smoothstep(.4,1.15,abs(range-uTarget.z));
          float inner = (1.0-smoothstep(.22,.65,abs(range-uTarget.z+2.2)))*
                        step(-.10,sin(atan(toMark.y,toMark.x+.0001)*24.0));
          vec2 course = uTarget.xy-uBoat.xy;
          float courseLength = max(length(course),.01);
          vec2 axis = course/courseLength;
          float along = dot(d,axis);
          float guide = (1.0-smoothstep(.25,.8,abs(dot(d,vec2(-axis.y,axis.x)))))*
                        step(9.0,along)*step(along,courseLength-uTarget.z)*step(.72,fract((along-uTime*2.0)/9.0));
          color = mix(color,vec3(1.0,.81,.37),max(ring,.67*inner));
          color = mix(color,vec3(.88,.95,.78),guide*.78);
          alpha = .76 + .19*max(glint,ring);
        } else {
          float sun = max(0.0,dot(vNormal,normalize(vec3(.70,.77,.38))));
          vec3 light = mix(vec3(1.08,1.02,.89), vec3(.94,.99,1.04), uWeather);
          color *= mix(vec3(.55,.67,.73),light,sun*.84+.13);
          if(vMaterial > .5 && vMaterial < 1.5 && abs(vNormal.y)<.2){
            vec2 uv = vec2(dot(vWorld.xz,vec2(vNormal.z,-vNormal.x))/3.6, vWorld.y/3.55);
            vec2 f = fract(uv);
            float window = smoothstep(.12,.20,f.x)*(1.0-smoothstep(.77,.85,f.x))*
                           smoothstep(.18,.26,f.y)*(1.0-smoothstep(.70,.79,f.y));
            float lamp = step(.91,fract(sin(dot(mod(floor(uv),61.0),vec2(3.71,1.83)))*41.91));
            color = mix(color,mix(vec3(.23,.36,.41),vec3(.97,.77,.44),lamp),window*(.78-.50*fog));
          }
          if(vMaterial > 3.5 && vMaterial < 4.5){
            float h = vWorld.y*vMirror;
            vec2 face = vec2(dot(vWorld.xz,vec2(vNormal.z,-vNormal.x)),h-32.8);
            float radius = length(face);
            if(abs(h-27.0)<.76 || abs(h-36.8)<.7 || abs(h-15.0)<.48) color=vec3(.94,.84,.66);
            if(radius < 2.52) color = radius > 2.20 ? vec3(.38,.29,.23) : vec3(.98,.92,.74);
            if((abs(face.x)<.14 && face.y>=0.0 && face.y<1.7) ||
               (abs(face.y+face.x*.40)<.14 && face.x>=0.0 && face.x<1.35)) color=vec3(.16,.23,.24);
          }
          if(vMaterial>4.5) color=uAccent*(.80+.20*sun);
          if(vMirror<0.0) color=mix(vec3(.16,.40,.42),color,.58+.10*sin(vWorld.y*.7+uTime));
        }
        gl_FragColor=vec4(mix(color,haze,.85*fog),alpha);
      }`
  };
  let cityVertices;

  function camera(s, aspect, overview, aerial = false) {
    // The fixed landward view keeps east consistently to screen-right while
    // the helm and chart use true bearings. The launch stays in the foreground.
    const spread = Math.max(1,1.65/aspect);
    const centreZ = Math.max(-15,s.z-155);
    const eye = aerial ? [85, 565*spread, centreZ+390*spread] : overview ? [s.x-34, 47, s.z+89] : [s.x-34, 34, s.z+67];
    const aim = aerial ? [85,0,centreZ] : overview ? [s.x+88, 16, s.z-108] : [s.x+20, 6, s.z-48];
    const vp = math.multiply(math.perspective((aspect < 1 ? 57 : 47)*Math.PI/180, aspect, 1.5, 4800), math.lookAt(eye, aim));
    return { vp, eye };
  }

  function makeRenderer(canvas, data) {
    const gl = canvas.getContext("webgl", { alpha: true, depth: true, antialias: true, powerPreference: "high-performance" });
    if (!gl) return null;
    const buffers = [];
    const attributes = "aPosition aNormal aColor aMaterial";
    const p = graphics.linkProgram(gl, shader, attributes, "uVP uOffset uRotation uMirror uTime uWeather uSpeed uBoat uTarget uAccent");
    const locations = attributes.split(" ").map(name => p[name]);
    let disposed = false;
    function upload(vertices) {
      const b = gl.createBuffer(); buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      return { buffer:b, count:vertices.length/mesh.stride };
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      for (const loc of locations) gl.disableVertexAttribArray(loc);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      gl.deleteProgram(p.program);
    }
    try {
      cityVertices ||= mesh.city(data);
      const city = upload(cityVertices.vertices), sea = upload(mesh.water());
      const reflection = { buffer: city.buffer, count: cityVertices.reflectionCount };
      const boat = upload(mesh.vessel(false)), ferry = upload(mesh.vessel(true)), buoy = upload(mesh.buoy());
      function draw(object, x = 0, y = 0, z = 0, heading = 0) {
        gl.uniform3f(p.uOffset,x,y,z); gl.uniform2f(p.uRotation,Math.cos(heading),Math.sin(heading));
        gl.bindBuffer(gl.ARRAY_BUFFER,object.buffer);
        for (let i = 0; i < 4; i++) gl.vertexAttribPointer(locations[i],i===3?1:3,gl.FLOAT,false,mesh.stride*4,i*12);
        gl.drawArrays(gl.TRIANGLES,0,object.count);
      }
      function render(s, view, t) {
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
        gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(p.program);
        for (const loc of locations) gl.enableVertexAttribArray(loc);
        const target = voyage.route[s.leg];
        gl.uniformMatrix4fv(p.uVP,false,view.vp);
        gl.uniform1f(p.uTime,t%2048); gl.uniform1f(p.uSpeed,s.speed); gl.uniform1f(p.uWeather,s.leg/2);
        gl.uniform3f(p.uBoat,s.x,s.z,s.heading);
        gl.uniform3f(p.uTarget,target.x,target.z,target.radius);
        gl.uniform3f(p.uAccent,1,.69,.23);
        gl.uniform1f(p.uMirror,-1); draw(reflection);
        gl.uniform1f(p.uMirror,1); draw(city);
        const mooring = world.ferry;
        draw(ferry,mooring.x,.07*Math.sin(t),mooring.z,mooring.heading);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        draw(sea); gl.disable(gl.BLEND);
        for (const [i, mark] of voyage.route.entries()) {
          if (i < s.results.length) gl.uniform3f(p.uAccent,.40,.94,.77);
          else if (i === s.leg) gl.uniform3f(p.uAccent,1,.71,.22);
          else gl.uniform3f(p.uAccent,.81,.47,.34);
          draw(buoy,mark.x,.15*Math.sin(t*1.5+i),mark.z);
        }
        draw(boat,s.x,.13*Math.sin(t*1.7),s.z,s.heading);
      }
      return { render, dispose };
    } catch (error) { dispose(); throw error; }
  }
  const api = { makeRenderer, camera };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).harbourView = api;
})(globalThis);
