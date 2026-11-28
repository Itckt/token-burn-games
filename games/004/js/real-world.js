(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./math.js'), require('./mesh.js'), require('./real-data.js'), require('./city.js'));
  else root.HarbourRealWorld = factory(root.HarbourMath, root.HarbourMesh, root.HarbourRealData, root.HarbourCity);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (M, G, RealData, City) {
  'use strict';

  // Scene units are tens of metres. Verified heights are distinct from the
  // deliberately approximate footprints, elevations and architectural details.
  const scale = 0.1, landTop = 0.35, clockDialRadius = 0.13;
  const landmarkDimensions = {
    clock: {widthMetres:12, depthMetres:12, heightMetres:51, bodyHeightMetres:44, rodHeightMetres:7,
      heightAccuracy:'AMO: 44 m tower plus 7 m lightning rod', footprintAccuracy:'approximate model',
      source:'https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_43/index.html',
      form:'Red brick and granite; square six-storey shaft, octagonal belfry and dome. This is not the Signal Hill time-ball tower.'},
    culturalCentre: {widthMetres:148, depthMetres:104, heightMetres:42,
      heightAccuracy:'approximate model', footprintAccuracy:'approximate model',
      source:'https://www.lcsd.gov.hk/en/hkcc/35A/35A_exhibition.html',
      form:'Interpretation of the curved roof and light tiled exterior; dimensions and roof profile are not surveyed.'},
    spaceMuseum: {widthMetres:84, depthMetres:52, heightMetres:28, outerDomeDiameterMetres:43,
      heightAccuracy:'approximate exterior model', footprintAccuracy:'approximate model',
      source:'https://hk.space.museum/en/web/spm/about-us.html',
      form:'Egg-shaped east wing and low west wing. The published 23 m diameter describes the inner projection screen, not this approximate exterior dome.'},
    wheel: {widthMetres:60, depthMetres:16, heightMetres:60, cabins:42,
      heightAccuracy:'Government / operator: 60 m overall height', footprintAccuracy:'approximate supports and gondolas',
      source:'https://www.gohk.gov.hk/en/spots/spot_detail.php?spot=Hong+Kong+Observation+Wheel',
      form:'42 fixed gondolas; overall height is 60 m, not a claim that the bare rim diameter is 60 m.'},
    ifc2: {widthMetres:68, depthMetres:68, heightMetres:420,
      heightAccuracy:'420 m project height reported by the architect; other measurement conventions differ', footprintAccuracy:'approximate model',
      source:'https://pcparch.com/work/ifc-hong-kong',
      form:'Tapered obelisk, stepped shoulders, sculpted crown and pale mullions; the 420 m convention is used consistently in this scene.'},
    boc: {widthMetres:60, depthMetres:60, heightMetres:367.4, bodyHeightMetres:315,
      heightAccuracy:'BOCHK: 315 m body; 367.4 m including the two masts', footprintAccuracy:'approximate model',
      source:'https://www.bochk.com/en/aboutus/corpprofile/boctower.html',
      form:'Four triangular shafts, diagonal braces and twin masts; cladding and footprint are simplified.'}
  };
  const ferryDimensions = {lengthMetres:35, beamMetres:8, heightMetres:8,
    accuracy:'Original green-and-white, double-ended ferry model with approximate proportions; not a surveyed vessel or an identified ship.'};
  const materials = {
    ground:G.solid([0.31,0.34,0.33]), quay:G.solid([0.40,0.42,0.39]), coping:G.solid([0.64,0.65,0.58]),
    road:G.solid([0.115,0.143,0.157]), pavement:G.solid([0.43,0.45,0.41]), marking:G.solid([0.69,0.65,0.49]),
    dark:G.solid([0.10,0.15,0.17]), glass:G.solid([0.20,0.32,0.35]), steel:G.solid([0.48,0.53,0.52]),
    ivory:G.solid([0.80,0.80,0.72]), roof:G.solid([0.34,0.38,0.39]), warm:G.light([0.76,0.63,0.42])
  };

  const cross2 = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function cleanPolygon(points) {
    const out = [];
    for (const p of points) {
      if (!Array.isArray(p) || p.length < 2 || !p.every(Number.isFinite)) throw new TypeError('Invalid land coordinate');
      if (!out.length || Math.hypot(p[0]-out[out.length-1][0],p[1]-out[out.length-1][1]) > 1e-8) out.push(p.slice(0,2));
    }
    if (out.length > 1 && Math.hypot(out[0][0]-out[out.length-1][0],out[0][1]-out[out.length-1][1]) < 1e-8) out.pop();
    for (let i=out.length-1; i>=0 && out.length>3; i--) {
      if (Math.abs(cross2(out[(i+out.length-1)%out.length],out[i],out[(i+1)%out.length])) < 1e-9) out.splice(i,1);
    }
    const area = out.reduce((a,p,i) => a + p[0]*out[(i+1)%out.length][1]-out[(i+1)%out.length][0]*p[1],0);
    if (area < 0) out.reverse();
    if (out.length < 3 || Math.abs(area) < 1e-8) throw new RangeError('Land polygon has no area');
    return out;
  }
  function triangulate(points) {
    const polygon = cleanPolygon(points), remaining = polygon.map((_,i)=>i), triangles = [];
    // Ear clipping keeps the concave piers and inlets: a triangle fan would fill
    // water across the harbour-facing recesses in these real coast polygons.
    while (remaining.length > 3) {
      let cut = false;
      for (let i=0; i<remaining.length; i++) {
        const a=remaining[(i+remaining.length-1)%remaining.length], b=remaining[i], c=remaining[(i+1)%remaining.length];
        if (cross2(polygon[a],polygon[b],polygon[c]) <= 1e-9) continue;
        const occupied = remaining.some(k => k!==a && k!==b && k!==c &&
          cross2(polygon[a],polygon[b],polygon[k]) >= -1e-9 &&
          cross2(polygon[b],polygon[c],polygon[k]) >= -1e-9 &&
          cross2(polygon[c],polygon[a],polygon[k]) >= -1e-9);
        if (occupied) continue;
        triangles.push([polygon[a],polygon[b],polygon[c]]);
        remaining.splice(i,1); cut=true; break;
      }
      if (!cut) throw new RangeError('Land polygon must be simple');
    }
    triangles.push(remaining.map(i=>polygon[i]));
    return triangles;
  }
  function pointInPolygon(point, points) {
    let inside=false;
    for (let i=0,j=points.length-1; i<points.length; j=i++) {
      const a=points[i],b=points[j];
      if ((a[1]>point[1]) !== (b[1]>point[1]) && point[0] < (b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    }
    return inside;
  }
  function pointOnLand(data, point) { return data.land.some(p=>pointInPolygon(point,p.points)); }
  function segmentInRect(a,b,rect,pad=0) {
    let lo=0,hi=1;
    for (let k=0;k<2;k++) {
      const min=(k ? rect.minZ : rect.minX)-pad, max=(k ? rect.maxZ : rect.maxX)+pad, d=b[k]-a[k];
      if (Math.abs(d)<1e-12) { if (a[k]<min || a[k]>max) return false; }
      else { const t1=(min-a[k])/d,t2=(max-a[k])/d; lo=Math.max(lo,Math.min(t1,t2)); hi=Math.min(hi,Math.max(t1,t2)); }
      if (hi<lo) return false;
    }
    return true;
  }
  function lotRect(lot,pad=0) {
    return {minX:lot.x-lot.width/2-pad,maxX:lot.x+lot.width/2+pad,minZ:lot.z-lot.depth/2-pad,maxZ:lot.z+lot.depth/2+pad};
  }
  function rectOnLand(data, rect) {
    const corners=[[rect.minX,rect.minZ],[rect.maxX,rect.minZ],[rect.maxX,rect.maxZ],[rect.minX,rect.maxZ]];
    return data.land.some(p => corners.every(c=>pointInPolygon(c,p.points)) &&
      !p.points.some((a,i)=>segmentInRect(a,p.points[(i+1)%p.points.length],rect)));
  }
  function roadWidth(road) { return road.type === 'Main Road' ? 1.3 : 0.9; }
  function roadClear(data, rect) {
    return !data.roads.some(r=>r.points.some((a,i)=>i && segmentInRect(r.points[i-1],a,rect,roadWidth(r)*0.5+0.5)));
  }
  function landmarkClear(data, rect) {
    return !data.landmarks.some(a=>{
      const d=landmarkDimensions[a.id]; if (!d) return false;
      const r=lotRect({x:a.x,z:a.z,width:d.widthMetres*scale,depth:d.depthMetres*scale},1.5);
      return rect.minX<r.maxX && rect.maxX>r.minX && rect.minZ<r.maxZ && rect.maxZ>r.minZ;
    });
  }
  function backgroundBuildings(data=RealData) {
    const rng=M.random(0x5245414c), out=[], extent=bounds(data);
    for (let z=extent.minZ+5;z<extent.maxZ-4;z+=7.2) for (let x=extent.minX+5;x<extent.maxX-4;x+=7.2) {
      const lot={x:x+(rng()-.5)*1.1,z:z+(rng()-.5)*1.1,width:2.5+rng()*2.2,depth:2.4+rng()*2.3,
        height:3.5+rng()*10.5,style:Math.floor(rng()*16),paint:0.8+rng()*0.22};
      // Leave the reclaimed Central waterfront / Tamar and the cultural forecourt
      // open. These context limits and the background blocks are interpretations,
      // unlike the embedded government road centre lines and coast vertices.
      if (lot.x>-66 && lot.x<57 && lot.z>0 && lot.z<78) continue;
      if (lot.x>22 && lot.z<0 && lot.z>-68) continue;
      const r=lotRect(lot);
      if (!rectOnLand(data,lotRect(lot,1.3)) || !roadClear(data,r) || !landmarkClear(data,r)) continue;
      if (Object.values(data.ferry ? {a:data.ferry.central,b:data.ferry.tst} : {}).some(p=>Math.hypot(lot.x-p[0],lot.z-p[1])<9)) continue;
      if (lot.z>75 && lot.x<-12) lot.height*=1.30;
      out.push(lot);
    }
    return out;
  }
  function closestRoad(data,lot,name) {
    let closest=null;
    for (const road of data.roads.filter(r=>r.name===name)) for (let i=1;i<road.points.length;i++) {
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const t=M.clamp(((lot.x-a[0])*dx+(lot.z-a[1])*dz)/(dx*dx+dz*dz),0,1);
      const point=[a[0]+dx*t,a[1]+dz*t],distance=Math.hypot(point[0]-lot.x,point[1]-lot.z);
      if (!closest || distance<closest.distance) closest={point,distance,road:road.name,roadId:road.id};
    }
    return closest;
  }
  function neonSigns(data=RealData,buildings=backgroundBuildings(data)) {
    const out=[],used=new Set();
    for (const [name,count] of [['Nathan Road',3],['Canton Road',2],['Des Voeux Road Central',2]]) {
      const candidates=buildings.map((b,i)=>({b,i,near:closestRoad(data,b,name)}))
        .filter(p=>p.near && p.near.distance<7 && !used.has(p.i)).sort((a,b)=>a.near.distance-b.near.distance);
      for (const candidate of candidates.slice(0,count)) {
        const {b,i,near}=candidate,dx=near.point[0]-b.x,dz=near.point[1]-b.z;
        const nx=Math.abs(dx)>Math.abs(dz)?Math.sign(dx):0,nz=nx?0:Math.sign(dz),projection=.33;
        const design=[0,1,2,3,4,0,2][out.length],height=.78+(out.length%3)*.09,width=height*192/688;
        out.push({x:b.x+nx*(b.width/2+projection),z:b.z+nz*(b.depth/2+projection),
          y:.65+(out.length%2)*.24,width,height,projection,yaw:Math.atan2(nz,nx),design,buildingIndex:i,
          road:near.road,roadId:near.roadId,roadDistance:near.distance,text:City.signDesigns[design].han,
          accuracy:'Original fictional shop lettering on an interpretive background building; not a claim about an actual business.'});
        used.add(i);
      }
    }
    return out;
  }
  function bounds(data=RealData) {
    const points=data.land.flatMap(p=>p.points);
    return {minX:Math.min(...points.map(p=>p[0])),maxX:Math.max(...points.map(p=>p[0])),
      minZ:Math.min(...points.map(p=>p[1])),maxZ:Math.max(...points.map(p=>p[1])),minY:-0.5,maxY:landTop+42};
  }
  function featureFocus(data=RealData,id) {
    if (typeof data==='string') { id=data;data=RealData; }
    const a=data.landmarks.find(p=>p.id===id), d=landmarkDimensions[id];
    if (!a || !d) return null;
    const height=d.heightMetres*scale,width=d.widthMetres*scale,depth=d.depthMetres*scale;
    return {id,target:[a.x,landTop+height/2,a.z],radius:Math.hypot(width,height,depth)/2,
      height,width,depth,top:landTop+height,ground:landTop,positionAccuracy:a.positionAccuracy};
  }

  function strip(mesh,a,b,width,y,material) {
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if (length<1e-5) return;
    const nx=-dz/length*width/2,nz=dx/length*width/2;
    mesh.face([[a[0]+nx,y,a[1]+nz],[b[0]+nx,y,b[1]+nz],[b[0]-nx,y,b[1]-nz],[a[0]-nx,y,a[1]-nz]],material);
  }
  function roadRibbon(points,width) {
    const centers=points.filter((p,i)=>!i || Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])>1e-8);
    if (centers.length<2) return [];
    const closed=Math.hypot(centers[0][0]-centers.at(-1)[0],centers[0][1]-centers.at(-1)[1])<1e-8;
    const count=centers.length-(closed?1:0),normal=(a,b)=>{
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);return [-dz/length,dx/length];
    };
    const sections=[];
    for (let i=0;i<count;i++) {
      const p=centers[i],previous=i?centers[i-1]:closed?centers[count-1]:null,next=i+1<count?centers[i+1]:closed?centers[0]:null;
      const before=previous?normal(previous,p):normal(p,next),after=next?normal(p,next):before;
      const sum=[before[0]+after[0],before[1]+after[1]],length=Math.hypot(...sum);
      const join=length>1e-8?sum.map(n=>n/length):after;
      // A bounded miter gives both segments exactly the same join. It prevents
      // pointed spikes at sharp source vertices without moving the centre line.
      const reach=Math.min(2,1/Math.max(.001,join[0]*after[0]+join[1]*after[1]));
      const offset=join.map(n=>n*reach),at=r=>[p[0]+offset[0]*r,p[1]+offset[1]*r];
      sections.push({center:p.slice(),left:at(width/2),right:at(-width/2),
        outerLeft:at(width/2+.14),outerRight:at(-width/2-.14)});
    }
    if (closed) sections.push(sections[0]);
    return sections;
  }
  function roadQuad(mesh,points,y,material) {
    // Wide roads around very tight bends can form a concave strip. Emit its
    // two triangles separately so an inward corner never produces a back face.
    for (const triangle of [[points[0],points[1],points[2]],[points[0],points[2],points[3]]]) {
      const area=cross2(...triangle);
      if (Math.abs(area)<1e-7) continue;
      const ordered=area<0?triangle:triangle.slice().reverse();
      mesh.face(ordered.map(p=>[p[0],y,p[1]]),material);
    }
  }
  function addLand(mesh,data) {
    for (const p of data.land) {
      for (const [a,b,c] of triangulate(p.points)) mesh.face([[a[0],landTop,a[1]],[c[0],landTop,c[1]],[b[0],landTop,b[1]]],materials.ground);
      const ring=cleanPolygon(p.points).reverse();
      for (let i=0;i<ring.length;i++) {
        const a=ring[i],b=ring[(i+1)%ring.length];
        mesh.face([[a[0],-.5,a[1]],[b[0],-.5,b[1]],[b[0],landTop,b[1]],[a[0],landTop,a[1]]],materials.quay);
      }
    }
    for (const coast of data.coasts) for (let i=1;i<coast.points.length;i++) strip(mesh,coast.points[i-1],coast.points[i],.16,landTop+.012,materials.coping);
  }
  function addRoads(mesh,data) {
    const segments=[];
    for (const road of data.roads) {
      const sections=roadRibbon(road.points,roadWidth(road));
      for (let i=1;i<sections.length;i++) {
        const a=sections[i-1],b=sections[i],mid=[(a.center[0]+b.center[0])/2,(a.center[1]+b.center[1])/2];
        if (pointOnLand(data,mid)) segments.push({a,b});
      }
    }
    // Sidewalks occupy the side bands only: no nearly coplanar pavement rectangle
    // sits underneath every asphalt segment. Lay all junction pavements first,
    // then the continuous carriageways so shared endpoints do not cut saw teeth.
    for (const {a,b} of segments) {
      roadQuad(mesh,[a.outerLeft,b.outerLeft,b.left,a.left],landTop+.024,materials.pavement);
      roadQuad(mesh,[a.right,b.right,b.outerRight,a.outerRight],landTop+.024,materials.pavement);
    }
    for (const {a,b} of segments) roadQuad(mesh,[a.left,b.left,b.right,a.right],landTop+.024,materials.road);
    for (const segment of segments) {
      const a=segment.a.center,b=segment.b.center;
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for (let t=.12;t<length-.18;t+=.85) {
        const from=t/length,to=Math.min(t+.32,length-.08)/length;
        strip(mesh,[M.mix(a[0],b[0],from),M.mix(a[1],b[1],from)],
          [M.mix(a[0],b[0],to),M.mix(a[1],b[1],to)],.025,landTop+.027,materials.marking);
      }
    }
  }
  function frame(anchor={x:0,z:0},yaw=0) {
    const c=Math.cos(yaw),s=Math.sin(yaw);
    return (x,y,z)=>[anchor.x+x*c-z*s,landTop+y,anchor.z+x*s+z*c];
  }
  function localBox(mesh,f,x,y,z,w,h,d,material,roof=material) {
    const lower=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>f(x+a*w/2,y,z+b*d/2));
    const upper=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>f(x+a*w/2,y+h,z+b*d/2));
    mesh.rings(lower,upper,material,roof);
  }
  function ring(f,y,w,d,cut=.18) {
    const x=w/2,z=d/2,bevel=Math.min(w,d)*cut;
    return [[-x+bevel,z],[x-bevel,z],[x,z-bevel],[x,-z+bevel],[x-bevel,-z],[-x+bevel,-z],[-x,-z+bevel],[-x,z-bevel]].map(p=>f(p[0],y,p[1]));
  }
  function dome(mesh,f,cx,y,cz,rx,ry,rz,material,slices=32,stacks=10) {
    let previous=Array.from({length:slices},(_,i)=>f(cx+rx*Math.cos(M.TAU*i/slices),y,cz-rz*Math.sin(M.TAU*i/slices)));
    for (let j=1;j<stacks;j++) {
      const a=j/stacks*Math.PI/2;
      const next=Array.from({length:slices},(_,i)=>f(cx+rx*Math.cos(a)*Math.cos(M.TAU*i/slices),y+ry*Math.sin(a),cz-rz*Math.cos(a)*Math.sin(M.TAU*i/slices)));
      for (let i=0;i<slices;i++) mesh.face([previous[i],previous[(i+1)%slices],next[(i+1)%slices],next[i]],material);
      previous=next;
    }
    for (let i=0;i<slices;i++) mesh.face([previous[i],previous[(i+1)%slices],f(cx,y+ry,cz)],material);
  }
  function addClock(mesh,a) {
    const f=frame(a),brick=G.solid([.61,.29,.21]),mortar=G.solid([.48,.30,.24]),stone=G.solid([.79,.77,.65]);
    localBox(mesh,f,0,0,0,1.2,.18,1.2,stone);
    localBox(mesh,f,0,.18,0,.85,3.1,.85,brick);
    for (let y=.35;y<3.25;y+=.14) localBox(mesh,f,0,y,0,.856,.009,.856,mortar);
    for (const x of [-.383,.383]) for (const z of [-.383,.383]) localBox(mesh,f,x,.18,z,.09,3.1,.09,stone);
    for (const y of [.18,1.13,2.02,2.69,3.28]) localBox(mesh,f,0,y,0,.95,y===3.28?.12:.055,.95,stone);
    for (const side of [-1,1]) {
      localBox(mesh,f,0,.42,side*.431,.20,.48,.008,materials.dark);
      localBox(mesh,f,side*.431,.42,0,.008,.48,.20,materials.dark);
      localBox(mesh,f,0,1.43,side*.431,.14,.34,.008,materials.dark);
      localBox(mesh,f,side*.431,1.43,0,.008,.34,.14,materials.dark);
    }
    const dial={tile:-7,color:[.91,.86,.68]},r=clockDialRadius;
    for (let side=0;side<4;side++) {
      const points=[],uv=[];
      for (let i=0;i<32;i++) {
        const theta=M.TAU*i/32,c=Math.cos(theta),s=Math.sin(theta),y=3.02+r*s;
        points.push(side===0?f(r*c,y,.432):side===1?f(-r*c,y,-.432):side===2?f(.432,y,-r*c):f(-.432,y,r*c));
        uv.push([c,s]);
      }
      mesh.face(points,dial,uv);
    }
    const level=(y,radius)=>G.horizontalRing(0,y,0,radius,8).map(p=>f(...p));
    mesh.rings(level(3.40,.38),level(3.50,.38),stone);
    mesh.rings(level(3.50,.26),level(3.97,.26),materials.dark);
    for (let i=0;i<8;i++) {
      const theta=M.TAU*i/8;
      mesh.beam(f(.33*Math.cos(theta),3.5,-.33*Math.sin(theta)),f(.33*Math.cos(theta),3.98,-.33*Math.sin(theta)),.032,stone,6);
    }
    mesh.rings(level(3.97,.39),level(3.98,.39),stone);
    dome(mesh,f,0,3.98,0,.39,.42,.39,stone,16,6);
    mesh.beam(f(0,4.4,0),f(0,5.1,0),.009,materials.steel,6);
  }
  function addCulturalCentre(mesh,a) {
    const f=frame(a),tile=G.solid([.78,.72,.64]),roof=G.solid([.84,.79,.69]);
    localBox(mesh,f,0,0,0,14.8,.20,10.4,materials.pavement);
    localBox(mesh,f,0,.20,0,13.8,.93,8.8,tile);
    const yAt=x=>1.43+2.77*Math.pow(Math.abs(x/7.1),1.65);
    for (let i=0;i<36;i++) {
      const x=-7.1+i*14.2/36,r=x+14.2/36,y=yAt(x),t=yAt(r);
      mesh.face([f(x,y,4.55),f(r,t,4.55),f(r,t,-4.55),f(x,y,-4.55)],roof);
      mesh.face([f(x,1.1,4.55),f(r,1.1,4.55),f(r,t,4.55),f(x,y,4.55)],tile);
      mesh.face([f(r,1.1,-4.55),f(x,1.1,-4.55),f(x,y,-4.55),f(r,t,-4.55)],tile);
      if (i>0 && i%3===0) mesh.beam(f(x,y+.008,-4.54),f(x,y+.008,4.54),.012,materials.ivory);
    }
    for (const x of [-7.1,7.1]) localBox(mesh,f,x,1.1,0,.025,3.1,9.1,tile);
    localBox(mesh,f,0,.35,4.59,10.5,.62,.03,materials.glass);
    for (let x=-5;x<=5;x+=.62) localBox(mesh,f,x,.21,4.72,.07,.98,.10,materials.ivory);
    for (let i=0;i<3;i++) localBox(mesh,f,0,.025+i*.05,4.94-i*.10,10.9,.05,.45,materials.coping);
  }
  function addSpaceMuseum(mesh,a) {
    const f=frame(a),cladding=G.solid([.85,.79,.66]);
    localBox(mesh,f,0,0,0,8.4,.20,5.2,materials.pavement);
    localBox(mesh,f,-2.5,.2,0,3.3,1.15,4.4,G.solid([.70,.67,.58]),materials.ivory);
    localBox(mesh,f,-2.5,.45,2.207,2.9,.45,.025,materials.glass);
    for (let x=-3.8;x<-1;x+=.3) localBox(mesh,f,x,.45,2.225,.026,.48,.02,materials.ivory);
    dome(mesh,f,1.25,.2,0,2.15,2.6,2.15,cladding,48,16);
    // Sparse curved seams suggest the exterior panels without photo textures.
    for (let k=0;k<12;k++) {
      const az=k*M.TAU/12;
      for (let j=0;j<14;j++) {
        const aa=j*Math.PI/28,bb=(j+1)*Math.PI/28;
        const p=angle=>f(1.25+2.153*Math.cos(angle)*Math.cos(az),.2+2.603*Math.sin(angle),-2.153*Math.cos(angle)*Math.sin(az));
        mesh.beam(p(aa),p(bb),.004,G.solid([.70,.66,.56]));
      }
    }
  }
  function wheelCabins() {
    return Array.from({length:42},(_,i)=>{
      const angle=M.TAU*i/42;
      return {x:2.75*Math.cos(angle),y:3.1+2.75*Math.sin(angle),z:0};
    });
  }
  function addWheel(mesh,a) {
    const f=frame(a),white=G.solid([.86,.85,.79]),red=G.solid([.68,.12,.09]),glass=G.solid([.12,.23,.28]);
    localBox(mesh,f,0,0,0,5.8,.05,1.6,materials.pavement);
    for (const z of [-.5,.5]) {
      for (const x of [-1.5,1.5]) mesh.beam(f(x,.06,z),f(0,3.1,z*.35),.065,white,6);
      for (let i=0;i<84;i++) {
        const aa=M.TAU*i/84,bb=M.TAU*(i+1)/84;
        mesh.beam(f(2.86*Math.cos(aa),3.1+2.86*Math.sin(aa),z*.45),f(2.86*Math.cos(bb),3.1+2.86*Math.sin(bb),z*.45),.04,white,4);
      }
    }
    wheelCabins().forEach((p,i)=>{
      mesh.beam(f(0,3.1,0),f(p.x,p.y,0),.012,white);
      localBox(mesh,f,p.x,p.y-.28,0,.25,.20,.25,glass);
      localBox(mesh,f,p.x,p.y-.30,0,.27,.05,.27,red);
      localBox(mesh,f,p.x,p.y-.08,0,.28,.05,.28,red);
      mesh.beam(f(p.x,p.y-.03,0),f(p.x,p.y+.015,0),.012,white);
      if (i%3===0) localBox(mesh,f,p.x,p.y-.02,.15,.025,.025,.015,materials.warm);
    });
    mesh.beam(f(0,3.1,-.35),f(0,3.1,.35),.13,red,12);
  }
  function addIFC(mesh,a) {
    const f=frame(a),glass=G.wall(14,[1.12,1.16,1.17]),pearl=G.solid([.67,.73,.72]);
    localBox(mesh,f,0,0,0,6.8,.45,6.8,materials.glass,materials.ivory);
    const levels=[[.45,5.6],[35.5,5.2],[37.6,4.9],[39.1,4.45],[40.5,4.0],[41.5,3.5]];
    for (let i=1;i<levels.length;i++) {
      mesh.rings(ring(f,levels[i-1][0],levels[i-1][1],levels[i-1][1]),ring(f,levels[i][0],levels[i][1],levels[i][1]),glass,materials.roof);
    }
    const crownLower=ring(f,41.5,3.5,3.5),crownUpper=ring(f,42,3.1,3.1);
    mesh.rings(crownLower,crownUpper,pearl,materials.roof);
    for (let side=0;side<4;side++) for (let k=-3;k<=3;k++) {
      const angle=side*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
      const p=(y,w)=>f(k*w/8*c-(w/2+.01)*s,y,k*w/8*s+(w/2+.01)*c);
      for (let i=1;i<levels.length;i++) mesh.beam(p(...levels[i-1]),p(...levels[i]),.022,pearl);
    }
    for (let i=0;i<8;i++) mesh.beam(crownLower[i],M.add(crownUpper[i],[0,-.03,0]),.028,materials.ivory);
  }
  function addBOC(mesh,a) {
    const f=frame(a),glass=G.wall(6,[.95,1.06,1.12]),brace=G.solid([.72,.76,.73]);
    localBox(mesh,f,0,0,0,6,.35,6,materials.glass,materials.ivory);
    const corners=[[-2.6,2.6],[2.6,2.6],[2.6,-2.6],[-2.6,-2.6]],heights=[31.5,26.4,21.8,18.9];
    for (let i=0;i<4;i++) {
      const p=corners[i],q=corners[(i+1)%4],h=heights[i],lower=[f(0,.35,0),f(p[0],.35,p[1]),f(q[0],.35,q[1])];
      const upper=[f(0,h,0),f(p[0],h,p[1]),f(q[0],h-4.2,q[1])];
      mesh.rings(lower,upper,glass,materials.steel);
      for (let j=0;j<3;j++) mesh.beam(upper[j],upper[(j+1)%3],.035,brace);
      mesh.beam(f(p[0],.35,p[1]),f(p[0],h,p[1]),.035,brace);
      mesh.beam(f(q[0],.35,q[1]),f(q[0],h-4.2,q[1]),.035,brace);
      const bay=(h-4.65)/4;
      for (let j=0;j<4;j++) {
        const y=.45+j*bay,top=.45+(j+1)*bay;
        mesh.beam(f(p[0],y,p[1]),f(q[0],top,q[1]),.028,brace);
        mesh.beam(f(q[0],y,q[1]),f(p[0],top,p[1]),.028,brace);
      }
    }
    mesh.beam(f(-.86,31.5,1.7),f(-.86,36.74,1.7),.022,brace,6);
    mesh.beam(f(-1.12,31.5,2.2),f(-1.12,35.6,2.2),.022,brace,6);
  }
  const landmarkBuilders={clock:addClock,culturalCentre:addCulturalCentre,spaceMuseum:addSpaceMuseum,wheel:addWheel,ifc2:addIFC,boc:addBOC};

  function addBackground(mesh,buildings) {
    for (const b of buildings) {
      const material=G.wall(b.style,[b.paint,b.paint,b.paint]);
      mesh.box(b.x,landTop,b.z,b.width,b.height,b.depth,material,materials.roof);
      mesh.box(b.x,landTop+b.height,b.z,b.width*.58,.18,b.depth*.56,materials.steel);
      if (b.style%3===0) mesh.box(b.x,landTop+b.height+.18,b.z,b.width*.28,.35,b.depth*.24,materials.roof);
    }
  }
  function addNeonSigns(mesh,signs) {
    for (const s of signs) {
      const f=frame(s,s.yaw),w=s.width,h=s.height,y=s.y;
      localBox(mesh,f,0,y-.02,0,w+.04,h+.04,.045,materials.dark);
      for (const level of [.15,.85]) {
        mesh.beam(f(-s.projection,y+h*level,-.05),f(w/2,y+h*level,-.05),.012,materials.steel);
        mesh.beam(f(-s.projection,y+h*level+.12,-.05),f(w/2,y+h*level,-.05),.009,materials.steel);
      }
      const r=City.signRect(s.design),l=(r.x+.5)/1024,t=(r.y+.5)/1024,right=(r.x+r.w-.5)/1024,b=(r.y+r.h-.5)/1024;
      const uv=[[l,b],[right,b],[right,t],[l,t]],material=G.wall(16+s.design);
      mesh.face([f(-w/2,y,.025),f(w/2,y,.025),f(w/2,y+h,.025),f(-w/2,y+h,.025)],material,uv);
      mesh.face([f(w/2,y,-.025),f(-w/2,y,-.025),f(-w/2,y+h,-.025),f(w/2,y+h,-.025)],material,uv);
    }
  }
  function addPromenadeLights(mesh,data) {
    for (const coast of data.coasts.filter(c=>c.id==='north'||c.id==='south')) {
      let travel=0,next=4;
      for (let i=1;i<coast.points.length;i++) {
        const a=coast.points[i-1],b=coast.points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        while (next<travel+length) {
          const t=(next-travel)/length,x=M.mix(a[0],b[0],t),z=M.mix(a[1],b[1],t);
          const nx=-(b[1]-a[1])/length*.25,nz=(b[0]-a[0])/length*.25;
          const p=[[x+nx,z+nz],[x-nx,z-nz]].find(c=>pointOnLand(data,c));
          if (p) {
            mesh.beam([p[0],landTop,p[1]],[p[0],landTop+.45,p[1]],.014,materials.steel);
            mesh.box(p[0],landTop+.45,p[1],.06,.045,.06,materials.warm);
          }
          next+=7;
        }
        travel+=length;
      }
    }
  }
  function terminalLayouts(data=RealData) {
    if (!data.ferry) return [];
    return ['central','tst'].map(id=>({id,x:data.ferry[id][0]+(id==='tst'?.4:0),z:data.ferry[id][1]+(id==='tst'?-.2:0),
      yaw:id==='central'?-1.18:.88,width:id==='central'?4.8:3.8,depth:id==='central'?1.65:1.25}));
  }
  function addTerminals(mesh,data) {
    for (const a of terminalLayouts(data)) {
      const f=frame(a,a.yaw),{id:name,width,depth}=a;
      // The verified terminal point anchors a small interpretive roof. The pier
      // itself comes from the coastline; this never inserts a rectangular island.
      // TST's roof centre is shifted about 4.5 m from the terminal marker so its
      // supports follow the mapped pier, not the water between its two fingers.
      localBox(mesh,f,0,.03,0,width,.24,depth,materials.ivory);
      for (let x=-width/2+.2;x<width/2;x+=.45) for (const z of [-depth*.43,depth*.43]) localBox(mesh,f,x,.27,z,.045,.70,.045,materials.ivory);
      for (const side of [-1,1]) {
        const roof=[f(-width/2,.97,side*depth/2),f(width/2,.97,side*depth/2),f(width/2,1.18,0),f(-width/2,1.18,0)];
        mesh.face(side<0?roof.reverse():roof,materials.glass);
      }
      localBox(mesh,f,0,.97,0,width,.05,.07,materials.ivory);
      if (name==='central') {
        localBox(mesh,f,-width/2+.6,.27,0,.56,1.22,.56,materials.ivory);
        localBox(mesh,f,-width/2+.6,1.49,0,.66,.09,.66,materials.coping);
      }
    }
  }
  function finishMetric(mesh) {
    const chunks=mesh.finish();
    for (const {vertices} of chunks) for (let i=0;i<vertices.length;i+=G.STRIDE) {
      if (vertices[i+8]>=0 && vertices[i+8]<16) {vertices[i+6]*=10;vertices[i+7]*=10;}
    }
    return chunks;
  }
  function buildLandmark(id,anchor={x:0,z:0}) {
    if (!landmarkBuilders[id]) throw new RangeError('Unknown real landmark');
    const mesh=new G.Mesh();landmarkBuilders[id](mesh,anchor);return finishMetric(mesh);
  }
  function buildWorld(data=RealData) {
    const mesh=new G.Mesh(),buildings=backgroundBuildings(data);
    addLand(mesh,data);addRoads(mesh,data);addBackground(mesh,buildings);addNeonSigns(mesh,neonSigns(data,buildings));
    for (const a of data.landmarks) if (landmarkBuilders[a.id]) landmarkBuilders[a.id](mesh,a);
    addTerminals(mesh,data);addPromenadeLights(mesh,data);
    return finishMetric(mesh);
  }
  function buildFerry() {
    const mesh=new G.Mesh(),green=G.solid([.10,.34,.24]),white=G.solid([.87,.86,.74]),glass=G.solid([.09,.19,.22]);
    const outline=[[-1.75,0],[-1.45,.36],[1.45,.36],[1.75,0],[1.45,-.36],[-1.45,-.36]];
    const ringAt=(y,factor)=>outline.map(([x,z])=>[x*factor,y,z*factor]);
    mesh.rings(ringAt(-.07,.84),ringAt(.16,1),green,white);
    mesh.rings(ringAt(.16,1),ringAt(.22,1),green,white);
    mesh.box(0,.22,0,2.9,.20,.64,white,white);
    for (const z of [-.325,.325]) {
      for (let i=0;i<13;i++) mesh.box(-1.32+i*.22,.255,z,.17,.12,.012,glass);
      mesh.box(0,.40,z,3.08,.045,.045,green);
    }
    mesh.box(0,.445,0,3.03,.045,.72,white);
    mesh.box(0,.49,0,2.52,.19,.59,white);
    for (const z of [-.301,.301]) for (let i=0;i<12;i++) mesh.box(-1.12+i*.204,.52,z,.157,.125,.009,glass);
    mesh.box(0,.68,0,2.72,.055,.70,white);
    for (const x of [-1.27,1.27]) mesh.box(x,.49,0,.30,.22,.60,white);
    for (const x of [-1.278,1.278]) mesh.box(x,.54,0,.312,.12,.45,glass);
    mesh.box(0,.735,0,.16,.065,.17,green);
    for (const z of [-.395,.395]) {
      mesh.beam([-1.43,.46,z],[1.43,.46,z],.008,white);
      for (let x=-1.35;x<1.4;x+=.25) mesh.beam([x,.22,z],[x,.46,z],.006,white);
      for (const x of [-1.32,-.68,.68,1.32]) mesh.box(x,.12,z,.10,.12,.01,materials.dark);
    }
    return mesh.finish();
  }
  const metadata={scale,metresPerUnit:10,landTopMetres:3.5,
    elevationAccuracy:'Flat ground / seawall top at an approximate 3.5 m datum; not surveyed elevations.',
    backgroundAccuracy:'Deterministic interpretive blocks on land, excluding mapped roads and landmark areas; not individual real buildings.',
    roadAccuracy:'Government centre-line geometry; widths, markings and surface elevations are illustrative.',
    terminalAccuracy:'Verified Transport Department terminal points with approximate pavilion roofs; actual pier outlines use government coastline geometry.',
    signAccuracy:'Seven small projecting neon plates reuse this project\'s original fictional bilingual shop names; they are not real business listings.',
    landmarks:landmarkDimensions,ferry:ferryDimensions};
  return {buildWorld,buildFerry,buildLandmark,landmarkDimensions,ferryDimensions,metadata,scale,landTop,clockDialRadius,
    bounds,featureFocus,backgroundBuildings,neonSigns,terminalLayouts,wheelCabins,triangulate,pointInPolygon,pointOnLand,rectOnLand,roadClear,landmarkClear,roadWidth,roadRibbon};
});
