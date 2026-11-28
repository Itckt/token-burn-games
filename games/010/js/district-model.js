/* A cutaway of Yung Shu Tau. X points east, Z south, Y up, all in metres. */
(function () {
  'use strict';
  const local = typeof module === 'object' && module.exports;
  const M = local ? require('./math.js') : PocketPlaces.math;
  const G = local ? require('./mesh.js') : PocketPlaces.mesh;
  const map = local ? require('./neighbourhood.js') : PocketPlaces.neighbourhood;
  const run = local ? require('./delivery.js') : PocketPlaces.delivery;
  const bounds = {west:-116,east:83,north:-70,south:73};
  const centre = [(bounds.west+bounds.east)/2,0,(bounds.north+bounds.south)/2];
  const identity = M.identity();
  const cube = G.box(1,1,1), drum = G.cylinder(.5,.5,1,10);
  const crown = G.ellipsoid(.5,.5,.5,8,4), pane = G.panel(1,1);
  const parks = map.features.map(f => ({id:f.id,ring:f.coordinates.slice(0,-1).map(map.project)}));
  const temple = parks.find(f => f.id === 'temple-site').ring;
  const garden = parks.find(f => f.id === 'garden-area').ring;
  const widths = {'temple-street':6.4,'market-street':5.5,'shanghai-street':9,
    'public-square-street':7.2,'nathan-road':7};
  function gapToLine(p,a,b) {
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const t=M.clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz || 1),0,1);
    return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
  }
  function simplify(points,tolerance=.35) {
    if (points.length < 3) return points;
    let split=0, largest=tolerance;
    for (let i=1;i<points.length-1;i++) {
      const gap=gapToLine(points[i],points[0],points.at(-1));
      if (gap>largest) { largest=gap; split=i; }
    }
    return split ? [...simplify(points.slice(0,split+1),tolerance).slice(0,-1),
      ...simplify(points.slice(split),tolerance)] : [points[0],points.at(-1)];
  }
  const roads = map.streets.flatMap(s => s.paths.map((points,i) => ({
    id:s.id, wayId:s.wayIds[i], width:widths[s.id], points:simplify(points.map(map.project))
  })));

  // Clip paved faces to the cut edge, including roads with both endpoints outside.
  function clip(ring) {
    for (const [axis,edge,sign] of [[0,bounds.west,1],[0,bounds.east,-1],[1,bounds.north,1],[1,bounds.south,-1]]) {
      if (!ring.length) break;
      const out=[];
      let a=ring.at(-1), insideA=(a[axis]-edge)*sign>=0;
      for (const b of ring) {
        const insideB=(b[axis]-edge)*sign>=0;
        if (insideA!==insideB) {
          const t=(edge-a[axis])/(b[axis]-a[axis]);
          out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
        }
        if (insideB) out.push(b);
        a=b; insideA=insideB;
      }
      ring=out;
    }
    return ring;
  }
  function floor(batch,ring,y,color,material=0) {
    if (ring.length<3) return;
    const mesh={positions:[],normals:[],uvs:[],indices:[]};
    let area=0;
    ring.forEach(([x,z],i) => {
      mesh.positions.push(x,y,z); mesh.normals.push(0,1,0); mesh.uvs.push(0,0);
      const next=ring[(i+1)%ring.length]; area+=x*next[1]-z*next[0];
    });
    for (let i=1;i<ring.length-1;i++) mesh.indices.push(0,area<0 ? i : i+1,area<0 ? i+1 : i);
    batch.add(mesh,identity,color,material);
  }
  function ribbon(batch,points,width,y,color,material=0) {
    const normals=points.slice(1).map(([x,z],i) => {
      const dx=x-points[i][0], dz=z-points[i][1], len=Math.hypot(dx,dz);
      return [-dz/len,dx/len];
    });
    let last;
    points.forEach(([x,z],i) => {
      const a=normals[Math.max(0,i-1)], b=normals[Math.min(i,normals.length-1)];
      const scale=width/2/Math.max(.5,1+a[0]*b[0]+a[1]*b[1]);
      const dx=(a[0]+b[0])*scale, dz=(a[1]+b[1])*scale;
      const sides=[[x+dx,z+dz],[x-dx,z-dz]];
      if (last) floor(batch,clip([last[0],sides[0],sides[1],last[1]]),y,color,material);
      last=sides;
    });
  }
  // Shapes in a local street-facing frame share the café's indexed batch format.
  function frame(batch,x=0,z=0,yaw=0) {
    const c=Math.cos(yaw), s=Math.sin(yaw);
    function put(mesh,lx,y,lz,w,h,d,color,material=0,turn=0,part=0) {
      const a=Math.cos(yaw+turn), b=Math.sin(yaw+turn);
      const mat=[a*w,0,-b*w,0, 0,h,0,0, b*d,0,a*d,0, x+c*lx+s*lz,y,z-s*lx+c*lz,1];
      batch.add(mesh,mat,color,material,.1,null,part);
    }
    return {put,box:(...args)=>put(cube,...args)};
  }
  function roofMesh() {
    const mesh={positions:[],normals:[],uvs:[],indices:[]};
    const xs=[-.5,-.38,0,.38,.5], zs=[-.5,-.38,0,.38,.5];
    function point(x,z) {
      const lift=Math.max(0,(Math.abs(x)-.38)/.12);
      const roof=1-Math.pow(Math.abs(z)*2,.70);
      return [x,roof+lift*(.08+.20*Math.abs(z)*2),z];
    }
    for (let i=1;i<xs.length;i++) for (let j=1;j<zs.length;j++) {
      const face=[point(xs[i-1],zs[j-1]),point(xs[i-1],zs[j]),point(xs[i],zs[j]),point(xs[i],zs[j-1])];
      const normal=M.unit(M.cross(M.sub(face[1],face[0]),M.sub(face[3],face[0])));
      const start=mesh.positions.length/3;
      for (const p of face) { mesh.positions.push(...p); mesh.normals.push(...normal); mesh.uvs.push(0,0); }
      mesh.indices.push(start,start+1,start+2,start,start+2,start+3);
    }
    return mesh;
  }
  function halls(batch) {
    // The source is the compound boundary. Fit five illustrative halls along
    // its long axis with the entrances facing west towards the garden.
    const [nw,sw,se,ne]=temple;
    const length=Math.hypot(sw[0]-nw[0],sw[1]-nw[1]);
    const depth=Math.hypot(ne[0]-nw[0],ne[1]-nw[1]);
    const yaw=Math.atan2(nw[1]-sw[1],sw[0]-nw[0]);
    const f=frame(batch,(nw[0]+sw[0]+se[0]+ne[0])/4,(nw[1]+sw[1]+se[1]+ne[1])/4,yaw);
    floor(batch,temple,.32,'#cfa783');
    // Low brick boundary with an opening on the garden side.
    const gate=temple[0].map((v,k)=>(v+temple[1][k])/2);
    const halfGap=[(sw[0]-nw[0])/length*2.2,(sw[1]-nw[1])/length*2.2];
    const wall=[gate.map((v,k)=>v+halfGap[k]),sw,se,ne,nw,gate.map((v,k)=>v-halfGap[k])];
    for (let i=1;i<wall.length;i++) {
      const [x,z]=wall[i-1], dx=wall[i][0]-x, dz=wall[i][1]-z;
      const side=frame(batch,x+dx/2,z+dz/2,Math.atan2(-dz,dx)), span=Math.hypot(dx,dz);
      side.box(0,.91,0,span,1.25,.52,'#b45e49');
      side.box(0,1.58,0,span,.15,.65,'#e0caa5');
    }
    const roof=roofMesh(), unit=(length-2)/5;
    for (let i=0;i<5;i++) {
      const x=(i-2)*unit, height=i===2 ? 5.65 : 4.5, d=depth*.70;
      f.box(x,.67,-1,unit-.15,.7,d+1,'#ae9f88');
      f.box(x,height/2+.85,-1,unit-.32,height,d,'#b25741');
      f.box(x,height*.40+.8,d/2-.91,unit*.31,height*.78,.25,'#663e34');
      f.box(x,1.04,d/2-.32,unit*.7,.35,1.8,'#ddcaab');
      for (const side of [-1,1]) {
        f.box(x+side*unit*.31,height/2+.8,d/2-.78,.52,height,.48,'#e1b990');
        f.put(drum,x+side*unit*.34,height+.05,d/2-.12,1.1,1.25,1.1,'#ef7350',2);
      }
      f.put(roof,x,height+.7,-1,unit+1.15,2.8,d+2.4,'#397d67');
      f.box(x,height+3.55,-1,unit+.85,.42,.62,'#d3bd85');
      f.box(x,height+.67,d/2+.23,unit+.8,.3,.42,'#a6b18a');
    }
  }
  function tree(batch,x,z,r,seed) {
    const f=frame(batch,x,z,seed);
    f.put(drum,0,.4,0,r*.95,.7,r*.95,'#b7b89b');
    f.put(drum,0,3.0,0,1.15,5.5,1.15,'#795e46');
    for (let i=0;i<5;i++) {
      const t=i*Math.PI*2/5, dx=Math.cos(t)*r*.4, dz=Math.sin(t)*r*.4;
      f.put(crown,dx,5.6+i%2,dz,r*1.15,r*.78,r*1.15,['#42816a','#528862','#749d67'][i%3]);
      if (i%2===0) f.put(drum,dx,3.35,dz,.22,4.3,.22,'#947953');
    }
    f.put(crown,0,7.2,0,r*1.28,r*.75,r*1.2,'#759d65');
  }
  function park(batch) {
    floor(batch,garden,.27,'#94ab80');
    const [ne,se,sw,,nw]=garden;
    function inside(u,v) {
      return [0,1].map(i=>(nw[i]*(1-u)+ne[i]*u)*(1-v)+(sw[i]*(1-u)+se[i]*u)*v);
    }
    ribbon(batch,[inside(.03,.50),inside(.98,.50)],4.8,.32,'#dbc9a3');
    ribbon(batch,[inside(.49,.02),inside(.49,.98)],3.8,.33,'#dbc9a3');
    for (const [u,v,r,i] of [[.20,.22,6,1],[.77,.22,5,2],[.25,.74,6.4,3],[.73,.76,5.7,4]]) {
      tree(batch,...inside(u,v),r,i);
    }
    const angle=Math.atan2(nw[1]-ne[1],ne[0]-nw[0]);
    for (const u of [.25,.72]) for (const v of [.40,.60]) {
      const f=frame(batch,...inside(u,v),angle);
      f.box(0,.85,0,3.1,.38,.95,'#925e41');
      f.box(0,1.25,-.45,3.1,.7,.22,'#b37d50');
    }
  }
  const facadeColors=['#e0b28e','#9cb3a3','#db927a','#d2c6a8','#8da6aa','#ddbb86'];
  function shops(batch,a,b,floors,depth,seed,pavement=6.4) {
    const dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz);
    const ux=dx/len, uz=dz/len, yaw=Math.atan2(-uz,ux);
    const step=(len-12)/floors.length, w=step-.65;
    floors.forEach((n,i) => {
      const distance=6+(i+.5)*step, setback=pavement+depth/2;
      const f=frame(batch,a[0]+ux*distance+uz*setback,a[1]+uz*distance-ux*setback,yaw);
      const k=seed+i, h=3.1*n+1, front=depth/2;
      f.box(0,h/2+.18,0,w,h,depth,facadeColors[k%6]);
      f.box(0,h-.05,0,w+.4,.52,depth+.4,'#e6d9ba');
      f.box(0,h+.30,0,w-.65,.35,depth-.65,'#959b8b');
      if (n>=3) {
        f.box(-w*.19,h+1.05,-depth*.18,w*.36,1.5,depth*.38,'#c2b49b');
        f.put(drum,w*.23,h+1.25,-depth*.18,2.1,1.9,2.1,'#72817b');
        f.put(drum,w*.23,h+2.27,-depth*.18,2.25,.22,2.25,'#bac1af');
      }
      const bays=Math.max(2,Math.floor(w/3)), shade=['#277462','#c15f48','#527e82'][k%3];
      for (let bay=0;bay<bays;bay++) {
        const x=((bay+.5)/bays-.5)*w, bw=w/bays;
        f.put(pane,x,1.45,front+.02,bw-.48,2.55,1,'#415955');
        for (let j=1;j<n;j++) {
          const lit=(j+bay+k)%3===0;
          f.put(pane,x,3.05*j+1.35,front+.04,bw*.64,1.45,1,lit ? '#c1bf9c' : '#627d7b',lit ? 1 : 0);
          f.put(pane,-x,3.05*j+1.35,-front-.04,bw*.59,1.28,1,'#70887e',(j+bay)%4===0 ? 1 : 0,Math.PI);
          if ((j+bay)%3===0) f.box(x+.44,3.05*j+.46,front+.28,.9,.55,.5,'#c5c3ad');
        }
        f.box(x,2.85,front+.65,bw-.03,.25,1.45,bay%2 ? '#f5d7ac' : shade);
      }
      f.box(0,3.45,front+.18,w-.28,.84,.4,shade);
      for (let j=1;j<n;j++) {
        f.box(0,3.05*j+.34,front+.12,w+.12,.22,.45,'#d0c1a1');
        f.put(pane,w/2+.03,3.05*j+1.4,0,depth*.58,1.2,1,'#657c76',0,Math.PI/2);
      }
      if (k%3===1) {
        f.box(w*.32,5.0,front+1.3,.65,3.1,1.85,'#b95140',2);
        f.box(w*.32,5.1,front+2.24,.27,1.8,.05,'#ffe3a2',2);
      }
    });
  }
  function node(id) {
    const way=map.data.ways.find(w=>w.nodeIds.includes(id));
    return map.project(way.coordinates[way.nodeIds.indexOf(id)]);
  }
  // Game stalls sit at the verges of the two real Temple Street approaches.
  // Each awning is a small striped ridge tent with an open front and a counter.
  function stalls(batch,from,to,rows) {
    const [x,z]=node(from), end=node(to);
    const yaw=Math.atan2(end[0]-x,end[1]-z), dx=Math.sin(yaw), dz=Math.cos(yaw);
    const roof={positions:[-1.65,2.75,-.5, 0,3.65,-.5, 0,3.65,.5, -1.65,2.75,.5,
      0,3.65,-.5, 1.65,2.75,-.5, 1.65,2.75,.5, 0,3.65,.5],
      normals:[-.48,.88,0,-.48,.88,0,-.48,.88,0,-.48,.88,0,
        .48,.88,0,.48,.88,0,.48,.88,0,.48,.88,0],
      uvs:Array(16).fill(0),indices:[0,3,2,0,2,1,4,7,6,4,6,5]};
    for (const [distance,side,stripe] of rows) {
      const offset=side*3.55;
      const f=frame(batch,x+dx*distance+dz*offset,z+dz*distance-dx*offset,yaw);
      for (const across of [-1.35,1.35]) for (const along of [-2,2]) {
        f.box(across,1.56,along,.14,2.8,.14,'#4a6359');
      }
      for (let i=-2;i<=2;i++) {
        const dye=i%2 ? '#f3d8b3' : stripe;
        f.put(roof,0,0,i*.95,1,1,.95,dye);
        f.put(pane,-side*1.65,2.56,i*.95,.95,.38,1,dye,0,-side*Math.PI/2);
      }
      f.box(0,.76,0,2.35,1.05,3.8,'#346b60');
      f.box(0,1.35,0,2.65,.2,4.1,'#d3a579');
      for (const along of [-1.15,.15,1.24]) f.box(-side*.42,1.65,along,1.1,.42,.8,'#b7744b');
    }
  }
  // Lamp locations and their shaded pools share the same curb offsets.
  const lamps=[
    [1625210063,2.0,-4.7], [1636768897,5.6,3.7], [1636768900,2.6,4.7], [7560529772,4.8,2.5]
  ].map(([id,dx,dz])=>{ const [x,z]=node(id); return [x+dx,z+dz]; });
  function marketFurniture(batch) {
    stalls(batch,1636768900,991295126,[[9,1,'#ae4e3c'],[15,1,'#467e86'],[24,-1,'#b55c40']]);
    stalls(batch,7262529678,6286086436,[[9,-1,'#428380'],[15,-1,'#b75440'],[24,1,'#4b7c93']]);
    const shade=G.cylinder(.68,.38,.50,8), globe=G.ellipsoid(.49,.55,.49,8,3);
    const head=G.ellipsoid(.31,.36,.31,7,3);
    for (const [i,[x,z]] of lamps.entries()) {
      const f=frame(batch,x,z);
      f.box(.95,2.75,0,.22,5.15,.22,'#39584f');
      f.box(.48,5.28,0,1.18,.19,.20,'#39584f');
      f.put(shade,0,5.03,0,1,1,1,'#477362');
      f.put(globe,0,4.63,0,1,1,1,'#ffcf83',1);
      if (i<3) {
        f.box(1.7,.62,.6,.62,.82,.42,'#394d58');
        f.box(1.7,1.38,.6,.82,.8,.56,['#a44936','#387384','#cd8a3f'][i]);
        f.put(head,1.7,2.08,.6,1,1,1,'#cc946d');
      }
    }
  }
  function town() {
    const batch=new G.Batcher(), board=frame(batch,centre[0],centre[2]);
    const w=bounds.east-bounds.west, d=bounds.south-bounds.north;
    board.box(0,-2.7,0,w,4.4,d,'#466e67');
    board.box(0,-1.05,0,w+.12,.4,d+.12,'#ccac76');
    board.box(0,-.26,0,w,.65,d,'#c6bda4');
    for (const road of roads) {
      ribbon(batch,road.points,road.width+2.1,.12,'#e6d8b8');
      ribbon(batch,road.points,road.width,.18,'#596b69',4);
    }
    for (const road of roads.filter(r=>r.id==='nathan-road' || r.id==='shanghai-street')) {
      road.points.slice(1).forEach(([x,z],i)=>{
        const [ax,az]=road.points[i], dx=x-ax, dz=z-az, length=Math.hypot(dx,dz);
        for (let s=1;s+2.2<length;s+=7.3) {
          ribbon(batch,[[ax+dx*s/length,az+dz*s/length],[ax+dx*(s+2.2)/length,az+dz*(s+2.2)/length]],.22,.206,'#e4cca0');
        }
      });
    }
    park(batch); halls(batch);
    const at=id=>map.project(map.places.find(p=>p.id===id).coordinate);
    const shanghai=at('public-shanghai'), north=at('public-temple'), south=at('market-temple');
    shops(batch,shanghai,north,[5,4,6,5],12,2);
    shops(batch,north,node(33004487),[5,7,5,6,4],14,0);
    shops(batch,node(1625210060),shanghai,[2,3,3,2],10,5);
    shops(batch,south,node(7560529772),[2,2,1,2],9,4);
    shops(batch,at('market-nathan'),south,[1,2,1],9,0,12);
    shops(batch,node(1183787459),node(1183787457),[5,4],9,1);
    shops(batch,node(1183787457),node(5057028185),[4,5],7,4);
    marketFurniture(batch);
    // A red-roof public light bus, parked on the far carriageway.
    const bus=frame(batch,...node(6384079187),.15);
    bus.box(0,1.45,0,2.7,2.15,7.1,'#e7cba4');
    bus.box(0,2.05,0,2.75,.82,6.4,'#496764');
    bus.box(0,2.7,0,2.85,.54,7.25,'#be5143');
    for (const x of [-1.32,1.32]) for (const z of [-2.2,2.2]) bus.box(x,.69,z,.37,.95,.96,'#3c4945');
    return batch.finish();
  }
  const {section}=run.routes.outbound;
  function markings(leg,margin,route=run.routes.outbound) {
    const {stops,section}=route;
    const batch=new G.Batcher(), start=leg ? stops[leg-1].metres : 0, end=stops[leg].metres;
    ribbon(batch,section(start,end),1.05,.245,'#e7b96d',3);
    for (let d=start+3;d<end-margin-1;d+=6.5) {
      ribbon(batch,section(d,Math.min(d+2.4,end)),.66,.265,'#fff0ba',3);
    }
    ribbon(batch,section(end-margin,end+margin),5.0,.28,'#4da88c',3);
    for (const line of [end-margin,end,end+margin]) {
      ribbon(batch,section(line-.17,line+.17),5.2,.30,'#f7ecc8',3);
    }
    return batch.finish();
  }
  function overview(route) {
    const batch=new G.Batcher();
    ribbon(batch,route.section(0,route.stops.at(-1).metres),1.45,.25,'#f5c478',3);
    for (const stop of route.stops) {
      ribbon(batch,route.section(stop.metres-1.5,stop.metres+1.5),5,.29,'#71bd9b',3);
    }
    return batch.finish();
  }
  const exitColors=['#f7c373','#86d5c6','#f19c93'];
  function signMarkings(junction) {
    const batch=new G.Batcher();
    junction.options.forEach((option,i)=>ribbon(batch,option.points,1.6,.28,exitColors[i],3));
    return batch.finish();
  }
  function courier() {
    const batch=new G.Batcher(), f=frame(batch);
    const loop=[];
    for (let i=0;i<=14;i++) loop.push([0,.73*Math.sin(i*Math.PI/7),.73*Math.cos(i*Math.PI/7)]);
    const tyre=G.tube(loop,.13,5);
    for (const z of [-1.15,1.15]) {
      f.put(tyre,0,.91,z,1,1,1,'#253f3c');
      for (let i=0;i<3;i++) {
        const y=.68*Math.sin(i*Math.PI/3), offset=.68*Math.cos(i*Math.PI/3);
        const spoke=G.tube([[0,-y,-offset],[0,y,offset]],.047,4);
        f.put(spoke,0,.91,z,1,1,1,'#ddd4ad',0,0,z<0 ? 1 : 2);
      }
    }
    const tubes=[[[0,.9,-1.15],[0,1.9,-.43],[0,1.0,.0],[0,1.9,.90],[0,.91,1.15]],
      [[0,1.85,-.43],[0,1.9,.90],[0,2.25,.81]]];
    for (const points of tubes) f.put(G.tube(points,.12,5),0,0,0,1,1,1,'#cf7651');
    f.box(0,1.95,-1.22,1.22,1.15,1.10,'#ebaa53');
    f.box(0,2.52,-1.22,1.27,.16,1.14,'#fff1be');
    f.put(crown,0,2.38,-.12,1.08,1.34,.83,'#44816f');
    f.put(crown,0,3.29,.05,.78,.84,.78,'#d9a27b');
    f.put(crown,0,3.56,.04,.88,.49,.87,'#cd6044');
    for (const x of [-.42,.42]) {
      f.put(G.tube([[x,2.66,0],[x,2.27,.42],[x,2.3,.82]],.12,5),0,0,0,1,1,1,'#ca9b79');
      f.put(G.tube([[x*.6,2.02,-.27],[x,1.61,.28],[x,1.02,-.05]],.17,5),0,0,0,1,1,1,'#404f53',0,0,x<0 ? 3 : 4);
    }
    return batch.finish();
  }
  function camera(width,height) {
    const view=M.lookAt([centre[0]-95,171,centre[2]+174],centre);
    const corners=[];
    for (const x of [bounds.west,bounds.east]) for (const z of [bounds.north,bounds.south]) {
      corners.push(M.transform4(view,x,-5,z,1),M.transform4(view,x,z<0 ? 20 : 5,z,1));
    }
    const xs=corners.map(p=>p[0]), ys=corners.map(p=>p[1]);
    const y=(Math.min(...ys)+Math.max(...ys))/2;
    const aspect=width/height;
    const half=Math.max((Math.max(...ys)-Math.min(...ys))/2+6,(Math.max(...xs)+7)/aspect);
    return M.multiply(M.ortho(-half*aspect,half*aspect,y-half,y+half,1,550),view);
  }
  function trackingCamera(wide,position,blend) {
    if (blend<=0) return wide;
    const target=M.transform4(wide,position.x,1.6,position.z,1), zoom=1+blend*.95;
    const close=new Float32Array(wide);
    for (const i of [0,1,4,5,8,9,12,13]) close[i]*=zoom;
    close[12]-=target[0]*zoom*blend*.88; close[13]-=target[1]*zoom*blend*.88;
    return close;
  }
  function junctionCamera(width,height,{point:{x,z}}) {
    const aspect=width/height, half=Math.max(31,33/aspect);
    const view=M.lookAt([x,100,z+27],[x,0,z]);
    return M.multiply(M.ortho(-half*aspect,half*aspect,-half,half,1,240),view);
  }
  const api={bounds,centre,roads,parks,lamps,simplify,clip,section,town,markings,overview,exitColors,
    signMarkings,courier,camera,trackingCamera,junctionCamera};
  if (local) module.exports=api;
  else PocketPlaces.districtModel=api;
})();
