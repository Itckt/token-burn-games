(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const S = node ? require('./hk-scene.js') : Nightline.hkScene;
  const R = node ? require('./rail-run.js') : Nightline.railRun;
  const { Mesh, paint, STRIDE } = node ? require('./mesh.js') : Nightline.mesh;
  const { course, local } = R;
  const bounds = [-285, -440, 1455, 315];
  const inside = p => p[0] >= bounds[0] && p[1] >= bounds[1] && p[0] <= bounds[2] && p[1] <= bounds[3];
  const K = { base:0, wall:1, roof:2, road:3, park:4, shade:5, bed:6, lamp:7, gate:8,
    body:9, glass:10, headlamp:11, landing:12, platform:13 };

  // Ramer–Douglas–Peucker in local metres. For closed rings, retain both
  // arcs between the first and most distant vertex. Keep the source outline
  // if the proposed simplification would noticeably change its area.
  function simplify(points, tolerance) {
    if (points.length < 3) return points;
    const a = points[0], b = points.at(-1), dx = b[0]-a[0], dz = b[1]-a[1];
    const length = dx*dx + dz*dz;
    let max = tolerance*tolerance, split = 0;
    for (let i = 1; i < points.length-1; i++) {
      const x = points[i][0]-a[0], z = points[i][1]-a[1];
      const t = length ? Math.max(0, Math.min(1, (x*dx + z*dz)/length)) : 0;
      const error = (x-dx*t)**2 + (z-dz*t)**2;
      if (error > max) { split = i; max = error; }
    }
    return split ? [...simplify(points.slice(0,split+1), tolerance).slice(0,-1),
      ...simplify(points.slice(split), tolerance)] : [a,b];
  }
  function outline(source) {
    const ring = S.cleanRing(source.map(local));
    if (ring.length < 5) return ring;
    const reduced = simplify([...ring,ring[0]], 1.15).slice(0,-1);
    return reduced.length >= 3 && Math.abs(S.ringArea(reduced)/S.ringArea(ring)-1) < 0.045 ? reduced : ring;
  }
  function buildingHeights(building, first, terrain) {
    const measured = Number.isFinite(building.height) && building.height > 0;
    const base = Number.isFinite(building.baseHeight) ? Math.max(0, building.baseHeight-terrain.at(...first)) : 0;
    const height = measured ? building.height : building.levels > 0 ? building.levels*3.25 : 9;
    return { base, top:base+height, measured };
  }
  function trackZ(x, route) {
    const p = route.points;
    let i = 1;
    while (i < p.length-1 && (route.westbound ? p[i][0] > x : p[i][0] < x)) i++;
    const a = p[i-1], b = p[i];
    return a[1] + (x-a[0])*(b[1]-a[1])/(b[0]-a[0]);
  }
  function railPoint(metres, side, height, route = course) {
    const p = route.at(metres);
    return [p.x-p.dz*side, height, p.z+p.dx*side];
  }
  function trainMesh(opposing=false) {
    const mesh = new Mesh(), steel = paint(opposing ? 0xb8c6c8 : 0xe3e2d8,K.body);
    const green = paint(opposing ? 0x436970 : 0x26bc91,K.body);
    const dark = paint(0x273646,K.body), rubber = paint(0x18232f,K.body), glazing = paint(0x91d8cd,K.glass);
    const lamp = paint(0xffe5a6,K.headlamp), tail = paint(0xff7258,K.headlamp);
    for (const nose of [0,-19]) {
      const rear = nose-17.8;
      mesh.box(rear+0.7,1.3,-2.5,nose-0.7,2.7,2.5,rubber);
      mesh.box(rear,2.4,-3.1,nose,6.5,3.1,steel);
      mesh.box(rear,2.9,-3.18,nose,3.6,3.18,green);
      mesh.box(rear+0.4,6.5,-2.8,nose-0.4,7.15,2.8,steel);
      mesh.box(rear+4,7.14,-1.65,nose-4,7.48,1.65,dark);
      for (let x = rear+0.9; x < nose-1.4; x += 3.25) {
        for (const side of [-1,1]) {
          const z = side*3.12;
          mesh.quad([x,4.0,z],[x+2.5,4.0,z],[x+2.5,5.9,z],[x,5.9,z],glazing);
        }
      }
    }
    mesh.box(-19.1,3.1,-2.5,-17.7,5.9,2.5,rubber);
    mesh.box(-0.04,4.25,-2.62,0.05,6.05,2.62,dark);
    for (const side of [-1,1]) {
      mesh.box(0.04,3,-0.42+2.25*side,0.15,3.8,0.42+2.25*side,lamp);
      mesh.box(-36.9,3.5,-0.33+2.25*side,-36.78,4.1,0.33+2.25*side,tail);
    }
    if (opposing) for (let i=9; i<mesh.vertices.length; i+=STRIDE) mesh.vertices[i]=0.75;
    return mesh;
  }
  function trackMesh(route) {
    const mesh = new Mesh();
    const point = (m,s,y) => railPoint(m,s,y,route);
    const start = point(-64,0,0), end = point(route.length+45,0,0);
    const line = [[start[0],start[2]], ...route.points, [end[0],end[2]]];
    S.lineRibbon(mesh,line,11,() => 0.6,paint(0x243d41,K.bed));
    for (const side of [-1,1]) {
      S.lineRibbon(mesh,line,0.85,() => 0.75,paint(0x60dfa8,K.lamp),side*5.3);
      S.lineRibbon(mesh,line,0.46,() => 1.15,paint(0xb4c9c3,K.lamp),side*1.8);
    }
    for (const m of [0,route.length]) {
      mesh.quad(point(m-50,-4,1.5),point(m+13,-4,1.5),point(m+13,-12,1.5),
        point(m-50,-12,1.5),paint(0xc7bda4,K.platform));
      mesh.quad(point(m-0.8,-12,1.65),point(m+0.8,-12,1.65),point(m+0.8,5,1.65),
        point(m-0.8,5,1.65),paint(0xffce71,K.lamp));
    }
    for (const [i,m] of [...route.gates.map(g => g.metres),route.length].entries()) {
      const material = paint(0xffc572,K.gate,i);
      for (const side of [-1,1]) {
        const high = point(m,side*6.6,10);
        mesh.tube(point(m,side*6.6,1.4),high,0.65,material,5);
        mesh.tube(high,point(m,side*4.5,10),0.65,material,5);
      }
    }
    // The opaque atlas uses this spare colour channel to select the active track.
    for (let i=9; i<mesh.vertices.length; i+=STRIDE) mesh.vertices[i] = route.westbound ? 0.5 : 0.25;
    return mesh;
  }
  function brakeMarker() {
    const mesh = new Mesh(), material = paint(0xb2eeff,K.landing);
    for (const side of [-1,1]) {
      S.triangle(mesh,[0,2.15,side*3.8],[-2.8,2.15,side*9.2],[2.8,2.15,side*9.2],material);
    }
    mesh.quad([-0.42,2.15,-4],[0.42,2.15,-4],[0.42,2.15,4],[-0.42,2.15,4],material);
    return mesh;
  }
  function buildScene(geography) {
    const { data } = geography, batches = new S.Batches(), land = new Mesh();
    const terrain = S.sourceTerrain(data.terrain, local);
    const heights = new Map(), landmarks = new Set(data.pois.map(p => p.featureId).filter(Boolean));
    const stats = { buildings:0, measured:0, roads:0, parks:0, sourceCorners:0, corners:0 };
    land.box(bounds[0],-12,bounds[1],bounds[2],0,bounds[3],paint(0x33495a,K.base));
    // A relief model on a level base. Measured upper building blocks retain
    // their clearance over the local DTM, including blocks on podiums.
    for (const b of data.buildings) {
      if (!inside(local(b.ring[0])) || (b.sourceArea < 115 && !landmarks.has(b.id))) continue;
      const ring = outline(b.ring);
      if (ring.length < 3 || !ring.every(inside)) continue;
      const holes = (b.holes || []).map(outline).filter(h => h.length >= 3);
      const { measured, base, top } = buildingHeights(b,ring[0],terrain);
      heights.set(b.id,top);
      const model = new Mesh(), landmark = landmarks.has(b.id);
      const stone = [0x8ba5a9,0x95a8b6,0x798eaa,0xb3aaa2][b.source.objectId % 4];
      const wall = paint(landmark ? 0x96bcb2 : stone,K.wall), roof = paint(landmark ? 0xb5c9ab : 0x91a6ad,K.roof);
      for (const [index, loop] of [ring,...holes].entries()) {
        const oriented = (S.ringArea(loop) > 0) === (index === 0) ? loop : loop.slice().reverse();
        let u = (b.source.objectId % 31)*3;
        for (let i = 0; i < oriented.length; i++) {
          const a = oriented[i], c = oriented[(i+1)%oriented.length], dx=c[0]-a[0], dz=c[1]-a[1];
          const length = Math.hypot(dx,dz), normal = [dz/length,0,-dx/length];
          const start = model.vertices.length/STRIDE, endU = u+length/3.8;
          model.vertex([a[0],base,a[1]],normal,[u,0],wall);
          model.vertex([c[0],base,c[1]],normal,[endU,0],wall);
          model.vertex([c[0],top,c[1]],normal,[endU,(top-base)/3.25],wall);
          model.vertex([a[0],top,a[1]],normal,[u,(top-base)/3.25],wall);
          model.indices.push(start,start+1,start+2,start,start+2,start+3);
          u = endU;
        }
      }
      for (const tri of S.triangulate(ring,holes)) {
        const face = tri.map(([x,z]) => [x,top,z]);
        S.triangle(model,...face,roof);
        S.triangle(model,...face,paint(0x253844,K.shade));
      }
      for (let i = 0; i < model.vertices.length; i += STRIDE) {
        const x = model.vertices[i];
        model.vertices[i+13] = model.vertices[i+2] - (trackZ(x,course)+trackZ(x,R.west))*0.5;
      }
      batches.append('solid',model);
      stats.buildings++; if (measured) stats.measured++;
      stats.sourceCorners += b.ring.length-1; stats.corners += ring.length;
    }
    for (const park of data.parks) {
      if (!inside(local(park.ring[0]))) continue;
      const ring = outline(park.ring);
      if (!ring.every(inside)) continue;
      const isCourt = ['pitch','track','playground'].includes(park.kind);
      const color = paint(isCourt ? 0x74978a : 0x476f66,K.park);
      for (const tri of S.triangulate(ring,(park.holes || []).map(outline))) {
        S.triangle(land,...tri.map(([x,z]) => [x,isCourt ? 0.21 : 0.14,z]),color);
      }
      stats.parks++;
    }
    const widths = { primary:13, secondary:11, tertiary:9, residential:6.5, unclassified:6.5, service:4, pedestrian:3 };
    for (const road of data.roads) {
      if (road.tunnel || !widths[road.kind]) continue;
      const points = simplify(road.points.map(local),1.15);
      if (!points.some(inside)) continue;
      const width = road.width > 0 ? road.width : widths[road.kind];
      S.lineRibbon(land,points,width+1.6,() => 0.31,paint(0x8b9e9d,K.park));
      S.lineRibbon(land,points,width,() => 0.40,paint(0x536677,K.road,Number(width >= 8)));
      stats.roads++;
    }
    batches.append('ground',land);
    batches.append('detail',trackMesh(course)); batches.append('detail',trackMesh(R.west));
    batches.append('detail',trainMesh()); batches.append('detail',trainMesh(true)); batches.append('detail',brakeMarker());
    const pois = data.pois.filter(p => ['festival-walk','hkbu-wys','hkbu-library','junction-road-park','kowloon-a2'].includes(p.id)).map(p => {
      const [x,z] = local(p.position);
      return { ...p, position:[x,(heights.get(p.featureId) || 0)+4,z] };
    });
    const finished = batches.finish();
    stats.triangles = finished.reduce((sum,b) => sum+b.indices.length/3,0);
    return { bounds:bounds.slice(), center:[590,9,-54], batches:finished, pois, stats };
  }

  const varying = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      #define MAP_PRECISION highp
    #else
      #define MAP_PRECISION mediump
    #endif
    varying MAP_PRECISION vec3 vWorld, vNormal, vColor;
    varying MAP_PRECISION vec2 vUV, vSurface;
  `;
  const vertex = `
    attribute vec3 aPosition, aNormal;
    attribute vec4 aColor;
    attribute vec2 aUV, aSurface;
    ${varying}
    uniform mat4 uViewProjection;
    uniform MAP_PRECISION vec4 uTrain;
    uniform vec4 uRear, uTraffic, uTrafficRear;
    uniform vec4 uLanding;
    uniform float uWest;
    uniform MAP_PRECISION vec3 uSun;
    void main() {
      vec3 p = aPosition, n = aNormal;
      bool marker = aSurface.x > 11.5 && aSurface.x < 12.5;
      bool inactive = (aColor.a == 0.25 && uWest > 0.5) || (aColor.a == 0.5 && uWest < 0.5);
      if (marker) {
        p.xz = mat2(uLanding.z,uLanding.w,-uLanding.w,uLanding.z)*p.xz + uLanding.xy;
      } else if (aSurface.x > 8.5 && aSurface.x < 11.5) {
        bool other = aColor.a == 0.75;
        vec4 pose=other ? uTraffic : uTrain;
        if (p.x < -18.4) { p.x+=19.0; pose=other ? uTrafficRear : uRear; }
        mat2 turn = mat2(pose.z,pose.w,-pose.w,pose.z);
        p.xz = turn*p.xz + pose.xy;
        n.xz = turn*n.xz;
      } else if (aSurface.x > 4.5 && aSurface.x < 5.5) {
        p.xz -= uSun.xz*min(40.0,0.66*p.y);
        p.y = 0.10;
      }
      vWorld=p; vNormal=n; vColor=aColor.rgb*(inactive ? 0.43 : 1.0); vUV=aUV; vSurface=aSurface;
      gl_Position=uViewProjection*vec4(p,1.0);
      if ((inactive && aSurface.x == 8.0) || (marker && dot(uLanding.zw,uLanding.zw) < 0.5)
          || (aColor.a == 0.75 && dot(uTraffic.zw,uTraffic.zw) < 0.5))
        gl_Position = vec4(2.0,2.0,2.0,1.0);
    }
  `;
  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    ${varying}
    uniform vec3 uEye, uSun, uFog, uChecks;
    uniform vec4 uTrain;
    uniform float uDaylight, uRain, uTime, uDawn, uAligned;
    float noise(vec2 p) {
      p = mod(p,79.0);
      return fract(sin(dot(p,vec2(12.71,31.79)))*4358.54);
    }
    void main() {
      float k = vSurface.x;
      if (vWorld.x < -285.1 || vWorld.x > 1455.1 || vWorld.z < -440.1 || vWorld.z > 315.1) discard;
      bool building = k>0.5 && k<2.5;
      if ((building || (k>4.5 && k<5.5)) && vWorld.x > -64.0 && vWorld.x < 1239.0 && abs(vSurface.y)<21.0) discard;
      // Open a viewing port through foreground towers as the train passes.
      // The direction includes camera elevation, so roofs behind it stay intact.
      if (building) {
        vec3 centre=vec3(uTrain.x-18.0*uTrain.z,4.6,uTrain.y-18.0*uTrain.w);
        vec3 sight=normalize((uEye-centre)*0.001), delta=(vWorld-centre)*0.01;
        float along=dot(delta,sight);
        vec3 across=delta-sight*along;
        if (along>0.0 && dot(across,across)<0.058) discard;
      }
      vec3 toEye=(uEye-vWorld)*0.001;
      float metres=length(toEye)*1000.0;
      vec3 n=normalize(vNormal), view=normalize(toEye);
      float sun=max(0.0,dot(n,uSun)), skylight=0.17*(1.0+n.y);
      vec3 light=vec3(0.28,0.36,0.49)+skylight+uDaylight*vec3(0.10,0.09,0.05);
      light+=sun*mix(vec3(0.15,0.22,0.27),vec3(0.87,0.52,0.29),uDaylight);
      light+=uDawn*(vec3(0.13,0.07,0.09)+sun*vec3(0.66,0.29,0.11));
      vec3 color=vColor*light;
      if (k<0.5 && n.y>0.5) {
        vec2 grid=abs(fract(vWorld.xz/50.0+0.5)-0.5);
        color+=0.034*(1.0-smoothstep(0.006,0.028,min(grid.x,grid.y)));
      } else if (k>0.5 && k<1.5) {
        vec2 cell=fract(vUV);
        float pane=step(0.13,cell.x)*step(cell.x,0.81)*step(0.18,cell.y)*step(cell.y,0.76);
        float lit=step(0.67,noise(floor(vUV)));
        float detail=1.0-smoothstep(430.0,1150.0,metres);
        vec3 glass=mix(vec3(0.17,0.29,0.36),vec3(1.0,0.79,0.49),lit*(1.0-uDaylight*0.72));
        color=mix(color,glass,pane*detail*0.86);
        color*=0.72+0.28*smoothstep(0.0,18.0,vWorld.y);
      } else if (k>2.5 && k<3.5) {
        float stripe=(1.0-smoothstep(0.10,0.34,abs(vUV.x)))*step(0.5,fract(vUV.y*0.54));
        color=mix(color,vec3(0.67,0.72,0.67),stripe*vSurface.y);
        // Pools of warm light follow the street ribbon's distance and width.
        float lampDistance = length(vec2(vUV.x*0.85,(fract(vUV.y/7.0)-0.5)*42.0));
        color+=vec3(0.18,0.115,0.04)*(1.0-smoothstep(0.0,12.0,lampDistance))*
          (1.0-uDaylight)*vSurface.y;
        float glint=pow(max(0.0,dot(view,reflect(-normalize(vec3(-0.6,0.8,-0.2)),n))),8.0);
        color+=uRain*glint*vec3(0.24,0.38,0.46);
      } else if (k>5.5 && k<6.5) {
        color+=0.05*step(0.80,fract(vUV.y*2.0));
        vec2 ahead=vWorld.xz-uTrain.xy;
        float along=dot(ahead,uTrain.zw), side=abs(dot(ahead,vec2(-uTrain.w,uTrain.z)));
        float beam=step(0.0,along)*(1.0-smoothstep(0.0,38.0,along))*(1.0-smoothstep(1.0,2.8+max(along,0.0)*0.14,side));
        color+=beam*vec3(0.69,0.54,0.25);
      } else if (k>6.5 && k<7.5) {
        color=vColor*0.92;
      } else if (k>7.5 && k<8.5) {
        float s=vSurface.y<0.5 ? uChecks.x : vSurface.y<1.5 ? uChecks.y : uChecks.z;
        color=s<0.0 ? vec3(1.0,0.36,0.29) : s>0.0 ? vec3(0.34,1.0,0.72) : vColor;
      } else if (k>8.5 && k<9.5) color=vColor*(0.74+0.30*max(n.y,0.0)+sun*0.16);
      else if (k>9.5 && k<11.5) color=vColor;
      else if (k>11.5 && k<12.5) color=mix(vec3(0.55,0.88,1.0),vec3(0.44,1.0,0.67),uAligned);
      else if (k>12.5) {
        float grout = step(0.05,fract(vUV.x*27.0))*step(0.06,fract(vUV.y*4.0));
        color=vColor*(0.59+grout*0.16);
        if (vUV.y>0.84 && vUV.y<0.94) color=vColor*vec3(1.18,0.98,0.50);
      }
      if (uRain>0.5 && k>1.5 && k<3.5 && n.y>0.7) {
        vec2 tile=vWorld.xz*0.22;
        float phase=fract(uTime*0.39788736+noise(floor(tile)));
        float ripple=abs(length(fract(tile)-0.5)-phase*0.43);
        color+=vec3(0.10,0.18,0.21)*(1.0-smoothstep(0.01,0.075,ripple))*(1.0-phase)*(1.0-smoothstep(190.0,480.0,metres));
      }
      float haze=smoothstep(330.0,1750.0,metres)*(0.17+uRain*0.12+uDawn*0.24);
      gl_FragColor=vec4(mix(color,uFog,haze),1.0);
    }
  `;
  const style = { build:buildScene, vertex, fragment,
    uniforms:['uTrain','uRear','uTraffic','uTrafficRear','uChecks','uWest','uLanding','uAligned','uDawn'], pixelBudget:1050000,
    sky: e => e.presetId==='january' ? [0.53+0.12*e.daylight,0.43+0.10*e.daylight,0.45+0.05*e.daylight] :
      e.rain ? [0.065,0.107,0.16] : [0.19,0.245,0.275],
    prepare(gl,u,e) {
      gl.uniform4fv(u.uTrain,e.train); gl.uniform3fv(u.uChecks,e.checks);
      const [x,z,dx,dz]=e.train;
      gl.uniform4fv(u.uRear,e.rear || [x-19*dx,z-19*dz,dx,dz]);
      gl.uniform4fv(u.uTraffic,e.traffic?.head || [0,0,0,0]);
      gl.uniform4fv(u.uTrafficRear,e.traffic?.rear || [0,0,0,0]);
      gl.uniform1f(u.uWest,Number(Boolean(e.westbound))); gl.uniform1f(u.uDawn,e.presetId==='january' ? e.twilight : 0);
      gl.uniform4fv(u.uLanding,e.landing || [0,0,0,0]); gl.uniform1f(u.uAligned,Number(Boolean(e.aligned)));
    } };
  function createRenderer(canvas, geography) { return S.createRenderer(canvas,geography,style); }
  function camera(metres, overview, aspect, route = course) {
    const p = route.at(metres), center = route.at(route.length/2);
    const approach = Math.min(1,Math.max(0,(metres-route.length+140)/140));
    const ease = approach*approach*(3-2*approach), lead = 30-37*ease;
    return { target:overview ? [center.x,8,-47] : [p.x+lead*p.dx,6,p.z+lead*p.dz],
      yaw:overview ? -0.11 : route.westbound ? 0.38 : -0.38, tilt:overview ? 0.98 : 0.72+0.14*ease,
      distance:overview ? Math.max(610,1680/Math.max(aspect,0.35)) : Math.max(250,295/Math.max(aspect,0.55))*(1-0.46*ease),
      maxDistance:5400 };
  }
  const api = { buildScene, createRenderer, camera, railPoint, outline, buildingHeights };
  if (node) module.exports=api;
  else Nightline.railDiorama=api;
})();
