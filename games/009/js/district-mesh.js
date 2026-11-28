(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./math.js") : root.FoundryMath,
    node ? require("./mesh.js") : root.FoundryMesh);
  if (node) module.exports = api;
  else root.FoundryDistrictMesh = api;
})(globalThis, function (M, G) {
  "use strict";
  const Y = [0,1,0], X = [1,0,0], Z = [0,0,1];
  const MAX_VERTICES = 60000, MAX_DETAIL_QUADS = 22000;
  const EPS = 1e-8;
  const palette = {
    pavement: G.color("b8b9ae"), kerb: G.color("dedbd0"), asphalt: G.color("525b5b"),
    pedestrian: G.color("9faaa0"), line: G.color("e9e3c7"), yellow: G.color("d5ba69"),
    roof: G.color("8c9993"), trim: G.color("c1c3b7"), dark: G.color("43585a"),
    glass: [G.color("243b41"),G.color("2c4649"),G.color("455b5d")],
    walls: ["b9b7a5","c5c5b6","b7c5b9","c7b9a9","a8b7b9","b8b8b1"].map(G.color),
    shops: ["30675f","b05845","556f86","a58548","53766c"].map(G.color)
  };
  const point = p => Array.isArray(p) && p.length >= 3 && p.slice(0,3).every(Number.isFinite);
  const distance2 = (a,b) => (a[0]-b[0])**2 + (a[2]-b[2])**2;
  const hash = value => {
    let out = 2166136261;
    for (const c of String(value)) out = Math.imul(out ^ c.charCodeAt(0),16777619);
    return out >>> 0;
  };
  function ring(points) {
    if (!Array.isArray(points) || !points.every(point)) return [];
    const clean = [];
    for (const p of points) if (!clean.length || distance2(p,clean.at(-1)) > EPS*EPS) clean.push(p.slice(0,3));
    if (clean.length > 1 && distance2(clean[0],clean.at(-1)) <= EPS*EPS) clean.pop();
    return clean.length >= 3 ? clean : [];
  }
  function area(points) {
    return points.reduce((sum,a,i) => {
      const b=points[(i+1)%points.length];
      return sum+a[0]*b[2]-b[0]*a[2];
    },0)/2;
  }
  const cross2 = (a,b,c) => (b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
  function inside(p, polygon) {
    let yes=false;
    for (let i=0,j=polygon.length-1; i<polygon.length; j=i++) {
      const a=polygon[i], b=polygon[j];
      if ((a[2]>p[2]) !== (b[2]>p[2]) && p[0]<(b[0]-a[0])*(p[2]-a[2])/(b[2]-a[2])+a[0]) yes=!yes;
    }
    return yes;
  }
  // Concave footprints need ear clipping; a fan would bridge alleys and
  // courtyards. Hole-bearing roofs use the supplied offline triangulation.
  function triangulate(points) {
    const clean=ring(points);
    if (Math.abs(area(clean))<EPS) return [];
    let changed=true;
    while (changed && clean.length>3) {
      changed=false;
      for (let i=0; i<clean.length; i++) {
        if (Math.abs(cross2(clean[(i+clean.length-1)%clean.length],clean[i],clean[(i+1)%clean.length]))<EPS) {
          clean.splice(i,1); changed=true; break;
        }
      }
    }
    const sign=area(clean)>0 ? 1 : -1, indices=clean.map((_,i)=>i), triangles=[];
    const inTriangle=(p,a,b,c)=>sign*cross2(a,b,p)>=-EPS && sign*cross2(b,c,p)>=-EPS && sign*cross2(c,a,p)>=-EPS;
    while (indices.length>3) {
      let found=false;
      for (let i=0; i<indices.length; i++) {
        const prev=indices[(i+indices.length-1)%indices.length], curr=indices[i], next=indices[(i+1)%indices.length];
        const a=clean[prev], b=clean[curr], c=clean[next];
        if (sign*cross2(a,b,c)<=EPS) continue;
        if (indices.some(j=>j!==prev && j!==curr && j!==next && inTriangle(clean[j],a,b,c))) continue;
        triangles.push([a,b,c]); indices.splice(i,1); found=true; break;
      }
      // Invalid/self-intersecting rings must not produce an invented roof.
      if (!found) return [];
    }
    if (indices.length===3) triangles.push(indices.map(i=>clean[i]));
    return triangles;
  }
  class Batches {
    constructor() { this.active=new Map(); this.chunks=[]; this.details=0; this.tile=-1; }
    close(material,g) {
      const mesh=g.finish(), v=mesh.vertices;
      const ranges=g.ranges.map((range,i) => {
        const next=g.ranges[i+1], count=(next?.first ?? mesh.indices.length)-range.first;
        if (range.tile===-1) return {first:range.first,count};
        // Include projecting signs, podiums and rooftops in the actual bounds.
        const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
        for (let j=range.start; j<(next?.start ?? v.length); j+=9) {
          for (let k=0; k<3; k++) { min[k]=Math.min(min[k],v[j+k]); max[k]=Math.max(max[k],v[j+k]); }
        }
        return {first:range.first,count,center:M.mul(M.add(min,max),0.5),extent:M.mul(M.sub(max,min),0.5)};
      });
      this.chunks.push({...mesh,material,ranges});
    }
    use(material, count) {
      let g=this.active.get(material);
      if (g && g.vertices.length/9+count>MAX_VERTICES) {
        this.close(material,g); g=null;
      }
      if (!g) { g=new G.Builder(); g.ranges=[]; this.active.set(material,g); }
      if (g.ranges.at(-1)?.tile!==this.tile) g.ranges.push({tile:this.tile,first:g.indices.length,start:g.vertices.length});
      return g;
    }
    quad(material,a,b,c,d,color,normal,farColor) { this.use(material,4).quad(a,b,c,d,color,normal,farColor); }
    triangle(material,a,b,c,color,normal=Y) {
      const g=this.use(material,3), i=g.vertex(a,normal,color);
      g.vertex(b,normal,color); g.vertex(c,normal,color); g.indices.push(i,i+1,i+2);
    }
    box(material,center,axes,sizes,color) { G.box(this.use(material,24),center,axes,sizes,color); }
    cylinder(material,a,b,radius,color,sides=8) { G.cylinder(this.use(material,4*sides+6),a,b,radius,color,sides); }
    finish() {
      for (const [material,g] of this.active) if (g.vertices.length) this.close(material,g);
      return this.chunks;
    }
  }
  function roadsOf(scene) {
    return (scene.roads || []).flatMap(road=> {
      if (!Array.isArray(road.points) || !road.points.every(point) || !Number.isFinite(road.width) || road.width<=0) return [];
      const points=[];
      for (const p of road.points) if (!points.length || distance2(points.at(-1),p)>EPS*EPS) points.push([p[0],0,p[2]]);
      if (points.length<2) return [];
      const distances=[0];
      for (let i=1; i<points.length; i++) distances.push(distances.at(-1)+Math.sqrt(distance2(points[i-1],points[i])));
      return [{...road,points,distances,length:distances.at(-1)}];
    });
  }
  function segmentsOf(roads) {
    return roads.flatMap((road,index)=>road.points.slice(1).map((b,i)=>({a:road.points[i],b,width:road.width,road:index})));
  }
  function nearest(p, segments, excluded=-1) {
    let best={distance:Infinity,p:null,segment:null};
    for (const segment of segments) {
      if (segment.road===excluded) continue;
      const {a,b}=segment, dx=b[0]-a[0], dz=b[2]-a[2];
      const t=M.clamp(((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz),0,1);
      const q=[a[0]+dx*t,0,a[2]+dz*t], distance=Math.sqrt(distance2(p,q));
      if (distance<best.distance) best={distance,p:q,segment};
    }
    return best;
  }
  function along(road,distance) {
    let index=1;
    while (index<road.distances.length-1 && road.distances[index]<distance) index++;
    const a=road.points[index-1], b=road.points[index];
    const t=M.clamp((distance-road.distances[index-1])/(road.distances[index]-road.distances[index-1]),0,1);
    return {p:M.lerp(a,b,t),t:M.unit(M.sub(b,a))};
  }
  function ribbon(road, half, elevation) {
    return road.points.map((p,i)=> {
      const before=M.unit(M.sub(p,road.points[Math.max(0,i-1)]));
      const after=M.unit(M.sub(road.points[Math.min(road.points.length-1,i+1)],p));
      const n0=[-before[2],0,before[0]], n1=[-after[2],0,after[0]];
      const normal=i===0 ? n1 : i===road.points.length-1 ? n0 : M.unit(M.add(n0,n1),n0);
      const length=half/Math.max(0.45,Math.abs(M.dot(normal,i===0 ? n1 : n0)));
      return [-1,1].map(side=>[p[0]+normal[0]*length*side,elevation,p[2]+normal[2]*length*side]);
    });
  }
  function flatMark(out,center,t,side,length,width,color) {
    const a=M.mul(t,length/2), b=M.mul(side,width/2);
    out.quad("marking",M.sub(M.sub(center,a),b),M.add(M.sub(center,a),b),
      M.add(M.add(center,a),b),M.sub(M.add(center,a),b),color,Y);
  }
  function makeRoads(out,roads,segments,scale) {
    const kerbHeight=0.025/scale, asphaltHeight=0.04/scale;
    for (const [index,road] of roads.entries()) {
      const sidewalk=(road.pedestrian ? 0.5 : 1.4)/scale;
      const outside=ribbon(road,road.width/2+sidewalk,kerbHeight);
      const inside=ribbon(road,road.width/2,asphaltHeight);
      for (let i=1; i<road.points.length; i++) {
        // Paved verges form the broad underlay. Asphalt sits just above it so
        // crossing roads stay open instead of inheriting a crossing pavement.
        out.quad("pavement",outside[i-1][0],outside[i-1][1],outside[i][1],outside[i][0],palette.pavement,Y);
        out.quad("road",inside[i-1][0],inside[i-1][1],inside[i][1],inside[i][0],
          road.pedestrian ? palette.pedestrian : palette.asphalt,Y);
      }
      // Markings are authored model detail, not surveyed traffic instructions.
      if (!road.pedestrian && road.width*scale>=6) {
        for (let distance=2/scale; distance<road.length-2/scale; distance+=5.2/scale) {
          const f=along(road,distance), near=nearest(f.p,segments,index);
          if (near.distance<(near.segment?.width || 0)*0.64+0.7/scale) continue;
          const side=[-f.t[2],0,f.t[0]], center=M.add(f.p,[0,0.075/scale,0]);
          flatMark(out,center,f.t,side,2.5/scale,0.11/scale,palette.line);
        }
      }
      for (const distance of [Math.min(road.length*0.25,road.width),Math.max(road.length*0.75,road.length-road.width)]) {
        if (road.pedestrian || road.length<road.width*3) continue;
        const f=along(road,distance), near=nearest(f.p,segments,index);
        if (near.distance>road.width*1.2) continue;
        const side=[-f.t[2],0,f.t[0]], stripes=Math.min(16,Math.floor(road.width*scale/0.75));
        for (let j=0; j<stripes; j++) {
          const offset=(j-(stripes-1)/2)*0.65/scale;
          // Yellow stripes illustrate a Hong Kong signalised crossing style;
          // this authored placement is not a survey of actual crossing sites.
          flatMark(out,M.add(M.madd(f.p,side,offset),[0,0.075/scale,0]),f.t,side,
            1.7/scale,0.34/scale,palette.yellow);
        }
      }
    }
  }
  function facePoint(a,t,n,d,y,offset=0) { return [a[0]+t[0]*d+n[0]*offset,y,a[2]+t[2]*d+n[2]*offset]; }
  function facade(out,a,b,normal,base,height,seed,segments,scale,detail,inner=false) {
    const length=Math.sqrt(distance2(a,b));
    if (length<EPS) return;
    const t=[(b[0]-a[0])/length,0,(b[2]-a[2])/length];
    const at=(d,y,offset=0)=>facePoint(a,t,normal,d,y,offset);
    const color=palette.walls[seed%palette.walls.length];
    // A cool foot and sunlit cornice give the dense street canyons depth
    // with the same four vertices, even under the low night-time fill.
    const foot=color.map((v,i)=>v*[0.73,0.78,0.82][i]);
    out.quad("solid",at(0,base),at(length,base),at(length,base+height),at(0,base+height),foot,normal,color);
    const midpoint=at(length/2,base), road=nearest(midpoint,segments);
    const roadFacing=!inner && road.p && road.distance<12/scale+road.segment.width &&
      M.dot(normal,M.unit(M.sub(road.p,midpoint)))>0.28;
    const floors=Math.max(1,Math.min(40,Math.floor(height*scale/3))), floorHeight=height/floors;
    const cells=Math.max(1,Math.min(40,Math.floor(length*scale/2.25))), cell=length/cells;
    const hasWindows=length*scale>=1.8 && height*scale>=1.5;
    if (hasWindows && roadFacing && out.details<MAX_DETAIL_QUADS) {
      out.quad("window",at(0.15/scale,base+0.08/scale,0.022/scale),
        at(length-0.15/scale,base+0.08/scale,0.022/scale),
        at(length-0.15/scale,base+floorHeight*0.77,0.022/scale),
        at(0.15/scale,base+floorHeight*0.77,0.022/scale),palette.glass[0],normal);
      out.details++;
    }
    for (let floor=0; hasWindows && floor<floors; floor++) {
      const low=base+floor*floorHeight, winY=low+floorHeight*0.23, winH=floorHeight*0.53;
      if (floor>0 && floor%3===0 && roadFacing && length*scale>=3) {
        out.quad("solid",at(0,low,0.015/scale),at(length,low,0.015/scale),
          at(length,low+0.09/scale,0.015/scale),at(0,low+0.09/scale,0.015/scale),palette.trim,normal);
      }
      for (let column=0; column<cells; column++) {
        const slot=detail.slot++;
        if (out.details>=MAX_DETAIL_QUADS) break;
        if (floor===0 && roadFacing || (slot+seed)%detail.stride!==0) continue;
        const left=column*cell+cell*0.20, right=(column+1)*cell-cell*0.20;
        const glass=palette.glass[(seed+floor*7+column*3+(column%3))%palette.glass.length];
        out.quad("window",at(left,winY,0.025/scale),at(right,winY,0.025/scale),
          at(right,winY+winH,0.025/scale),at(left,winY+winH,0.025/scale),glass,normal);
        if (!inner && (seed+floor+column)%12===0 && out.details<MAX_DETAIL_QUADS-1) {
          out.box("solid",at(right-0.30/scale,winY-0.16/scale,0.24/scale),[t,Y,normal],
            [0.62/scale,0.34/scale,0.46/scale],palette.trim);
          out.details++;
        }
        out.details++;
      }
    }
    // Projecting shop signs and striped canvas awnings have real metre-based
    // proportions; their colours and shop-front layouts are original artwork.
    if (roadFacing && length*scale>2.4) {
      const shop=palette.shops[seed%palette.shops.length], y=base+Math.min(height*0.75,2.65/scale);
      out.box("emissive",at(length/2,y,0.13/scale),[t,Y,normal],[length*0.92,0.52/scale,0.22/scale],shop);
      // The shader paints the half-metre stripes across these two continuous faces.
      out.quad("awning",at(0,y-0.10/scale,0.18/scale),at(length,y-0.10/scale,0.18/scale),
        at(length,y-0.45/scale,1.05/scale),at(0,y-0.45/scale,1.05/scale),shop,M.unit(M.add(Y,M.mul(normal,0.40))));
      out.quad("awning",at(0,y-0.45/scale,1.05/scale),at(length,y-0.45/scale,1.05/scale),
        at(length,y-0.65/scale,1.05/scale),at(0,y-0.65/scale,1.05/scale),shop,normal);
    }
    if (!inner) {
      out.quad("solid",at(0,base+height),at(length,base+height),
        at(length,base+height+0.24/scale),at(0,base+height+0.24/scale),palette.trim,normal);
    }
  }
  function detailPotential(building,scale) {
    if (!Array.isArray(building.rings) || !Number.isFinite(building.height) || building.height*scale<1.5) return 0;
    const floors=Math.max(1,Math.min(40,Math.floor(building.height*scale/3)));
    return building.rings.reduce((sum,input)=> {
      const points=ring(input);
      return sum+points.reduce((total,a,i)=> {
        const length=Math.sqrt(distance2(a,points[(i+1)%points.length]))*scale;
        return total+(length<1.8 ? 0 : floors*Math.max(1,Math.min(40,Math.floor(length/2.25))));
      },0);
    },0);
  }
  function makeBuilding(out,building,segments,scale,detail) {
    if (!Array.isArray(building.rings) || !building.rings.length) return false;
    const outer=ring(building.rings[0]);
    if (!outer.length || Math.abs(area(outer))<EPS || !Number.isFinite(building.height) || building.height<=0) return false;
    const rings=[outer,...building.rings.slice(1).map(ring).filter(r=>r.length && Math.abs(area(r))>EPS)];
    const base=Number.isFinite(building.base) ? building.base : rings[0][0][1], height=building.height;
    const seed=hash(building.id ?? building.name ?? JSON.stringify(rings[0]));
    for (const [r,points] of rings.entries()) {
      const sign=(area(points)>0 ? 1 : -1)*(r===0 ? 1 : -1);
      for (let i=0; i<points.length; i++) {
        const a=points[i], b=points[(i+1)%points.length], t=M.unit([b[0]-a[0],0,b[2]-a[2]]);
        const normal=M.mul([t[2],0,-t[0]],sign);
        facade(out,a,b,normal,base,height,seed+i,segments,scale,detail,r>0);
      }
    }
    const triangles=Array.isArray(building.roofTriangles) ? building.roofTriangles : rings.length===1 ? triangulate(rings[0]) : [];
    for (const triangle of triangles) {
      if (!Array.isArray(triangle) || triangle.length!==3 || !triangle.every(point) || Math.abs(cross2(...triangle))<EPS) continue;
      out.triangle("solid",...triangle.map(p=>[p[0],base+height,p[2]]),palette.roof,Y);
    }
    const center=M.mul(rings[0].reduce((sum,p)=>M.add(sum,p),[0,0,0]),1/rings[0].length);
    const canFit=inside(center,rings[0]) && !rings.slice(1).some(r=>inside(center,r));
    if (triangles.length && canFit && Math.abs(area(rings[0]))*scale*scale>25) {
      const top=[center[0],base+height,center[2]];
      out.box("solid",M.add(top,[0,0.35/scale,0]),[X,Y,Z],[1.6/scale,0.70/scale,1.35/scale],palette.trim);
      out.cylinder("solid",M.add(top,[0.7/scale,0.70/scale,0]),M.add(top,[0.7/scale,1.70/scale,0]),0.57/scale,palette.dark,10);
    }
    return true;
  }
  function makeLandmarks(out,landmarks,scale) {
    for (const landmark of landmarks || []) {
      if (!point(landmark.p)) continue;
      const p=landmark.p, color=landmark.kind==="mtr" ? G.color("bc5546") : landmark.kind==="electronics" ? G.color("527e8e") : G.color("628b63");
      // Small model wayfinding beacons locate source-backed POIs. These are
      // original display furniture, not reproductions of transport logos.
      out.box("solid",M.add(p,[0,0.08/scale,0]),[X,Y,Z],[0.64/scale,0.16/scale,0.64/scale],palette.dark);
      out.box("solid",M.add(p,[0,1.15/scale,0]),[X,Y,Z],[0.12/scale,2.30/scale,0.12/scale],palette.dark);
      out.box("emissive",M.add(p,[0,2.32/scale,0]),[X,Y,Z],[0.92/scale,0.52/scale,0.14/scale],color);
      out.box("solid",M.add(p,[0,2.32/scale,0.075/scale]),[X,Y,Z],[0.68/scale,0.055/scale,0.012/scale],palette.line);
    }
  }
  function build(scene) {
    if (!scene || !scene.bounds || !point(scene.bounds.min) || !point(scene.bounds.max) ||
        scene.bounds.max.some((v,i)=>v<scene.bounds.min[i])) throw new TypeError("A finite district bounding box is required");
    const scale=Number.isFinite(scene.metresPerUnit) && scene.metresPerUnit>0 ? scene.metresPerUnit : 1;
    const out=new Batches(), roads=roadsOf(scene), segments=segmentsOf(roads);
    const min=scene.bounds.min, max=scene.bounds.max, margin=5/scale;
    out.box("pavement",[(min[0]+max[0])/2,-0.13/scale,(min[2]+max[2])/2],[X,Y,Z],
      [Math.max(0.1,max[0]-min[0])+margin*2,0.24/scale,Math.max(0.1,max[2]-min[2])+margin*2],palette.pavement);
    makeRoads(out,roads,segments,scale);
    let buildings=0,detailBuildings=0;
    // Keep neighbouring buildings together in the same static index buffers.
    // One draw per material chunk still covers the overview; close-ups can
    // skip whole 80 m blocks without allocating a second copy of the city.
    const tileSize=80/scale, columns=Math.max(1,Math.ceil((max[0]-min[0])/tileSize));
    const buildingsByTile=(scene.buildings || []).map(building=>{
      const p=building.rings?.[0]?.[0];
      const tile=point(p) ? Math.floor((p[2]-min[2])/tileSize)*columns+Math.floor((p[0]-min[0])/tileSize) : 0;
      return {building,tile,potential:detailPotential(building,scale)};
    }).sort((a,b)=>a.tile-b.tile);
    const weight=buildingsByTile.reduce((sum,item)=>sum+Math.sqrt(item.potential),0) || 1;
    for (const {building,tile,potential} of buildingsByTile) {
      // A per-building sampling stride spreads detail across the whole city,
      // rather than spending the allowance on the first source IDs alone.
      const allowance=MAX_DETAIL_QUADS*0.86*Math.sqrt(potential)/weight;
      const detail={slot:0,stride:Math.max(1,Math.ceil(potential/Math.max(1,allowance)))};
      out.tile=tile;
      const before=out.details;
      if (makeBuilding(out,building,segments,scale,detail)) buildings++;
      if (out.details>before) detailBuildings++;
    }
    out.tile=-1;
    makeLandmarks(out,scene.landmarks,scale);
    const chunks=out.finish();
    return {chunks,bounds:scene.bounds,stats:{roads:roads.length,buildings,
      vertices:chunks.reduce((sum,c)=>sum+c.vertices.length/9,0),triangles:chunks.reduce((sum,c)=>sum+c.indices.length/3,0),
      chunks:chunks.length,detailQuads:out.details,detailBuildings}};
  }
  return {MAX_VERTICES,MAX_DETAIL_QUADS,area,triangulate,build};
});
