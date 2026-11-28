(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../src/mesh.js'), require('../src/math.js'), require('./district.js'));
  else root.Atlas.busWorld = factory(root.Atlas.mesh,root.Atlas.math,root.Atlas.district);
})(globalThis, function (G,M,D) {
  'use strict';
  const {Mesh,MAT} = G, up = [0,1,0];
  const sizes = {
    house:[12,10,8], residential:[14,11,11], apartments:[21,17,36],
    school:[30,17,16], university:[33,19,24], college:[28,17,19],
    retail:[64,43,29], train_station:[23,13,6], kindergarten:[13,10,7],
    commercial:[21,16,19], office:[24,17,25], roof:[9,7,3], service:[7,6,4]
  };
  const stone = ['#dfccb3','#e3d9be','#d4cdc2','#c5d5bd','#e0c6ac','#dbd7c6'];
  function plan(x,z,angle,points) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return points.map(([a,b]) => [x+c*a-s*b,z+s*a+c*b]);
  }
  function rectangle(x,z,w,d,angle) {
    const a=w/2, b=d/2;
    return plan(x,z,angle,[[-a,-b],[a,-b],[a,b],[-a,b]]);
  }
  const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function ringArea(ring) {
    return ring.reduce((s,a,i) => {
      const b=ring[(i+1)%ring.length];
      return s+a[0]*b[1]-b[0]*a[1];
    },0)/2;
  }
  function roof(mesh,ring,height,color) {
    // Ear clipping also covers a concave outline when a source ring survives.
    const left = ring.slice();
    while (left.length > 2) {
      const n=left.length;
      const i=left.findIndex((b,i) => {
        const a=left[(i+n-1)%n], c=left[(i+1)%n];
        return cross(a,b,c)>.00001 && !left.some(p => p!==a && p!==b && p!==c &&
          cross(a,b,p)>=0 && cross(b,c,p)>=0 && cross(c,a,p)>=0);
      });
      if (i<0) break;
      mesh.face([left[(i+n-1)%n],left[i],left[(i+1)%n]].map(([x,z]) => [x,height,z]),color,MAT.stone,up);
      left.splice(i,1);
    }
  }
  function solid(mesh,points,bottom,top,wall,lid,mat=MAT.stone) {
    const ring = ringArea(points)<0 ? points.slice().reverse() : points;
    for (let i=0; i<ring.length; i++) {
      const [x,z]=ring[i], [u,v]=ring[(i+1)%ring.length];
      mesh.face([[x,bottom,z],[x,top,z],[u,top,v],[u,bottom,v]],wall,mat,[v-z,0,x-u]);
    }
    roof(mesh,ring,top,lid);
  }
  function ribbon(mesh,points,width,y,color,mat=MAT.stone) {
    let previous;
    for (let i=0; i<points.length; i++) {
      const a=points[Math.max(0,i-1)], b=points[Math.min(i+1,points.length-1)], p=points[i];
      const k=width*.5/(D.distance(a,b)||1), dx=(b[1]-a[1])*k, dz=(a[0]-b[0])*k;
      const edge=[[p[0]-dx,y,p[1]-dz],[p[0]+dx,y,p[1]+dz]];
      if (previous) mesh.face([previous[0],previous[1],edge[1],edge[0]],color,mat,up);
      previous=edge;
    }
  }
  function roadsAndTracks(mesh,district) {
    for (const road of district.roads) {
      const {width:w,pts} = road;
      if (w<3.4) { ribbon(mesh,pts,w,.042,'#cac5a9'); continue; }
      ribbon(mesh,pts,w+2.6,.075,'#d2c2ab',MAT.paving);
      ribbon(mesh,pts,w,.12,'#595c60');
      if (w<6.4) continue;
      for (let i=1;i<pts.length;i++) {
        const a=pts[i-1], b=pts[i], length=D.distance(a,b);
        for (let at=4;at<length-4;at+=12)
          ribbon(mesh,[D.between(a,b,at/length),D.between(a,b,Math.min(at+3.6,length-2)/length)],.14,.146,'#e5ddbe');
      }
    }
    for (const r of district.rail) {
      if (r.kind==='platform' && r.pts.length>1) ribbon(mesh,r.pts,4,.24,'#b7ada1');
      if (r.kind!=='rail' || r.pts.length<2) continue;
      ribbon(mesh,r.pts,3.1,.09,'#8f8278');
      for (let i=1;i<r.pts.length;i++) {
        const a=r.pts[i-1], b=r.pts[i], k=.72/D.distance(a,b);
        const x=(a[1]-b[1])*k, z=(b[0]-a[0])*k;
        for (const s of [-1,1]) ribbon(mesh,[[a[0]+s*x,a[1]+s*z],[b[0]+s*x,b[1]+s*z]],.14,.108,'#b6b2a7');
      }
    }
  }
  function streetEdges(roads) {
    const edges=[];
    for (const r of roads.filter(r => r.width>=4)) {
      for (let i=1;i<r.pts.length;i++) edges.push({a:r.pts[i-1],b:r.pts[i],width:r.width});
    }
    return edges;
  }
  function buildingPlan(b,edges) {
    const source=b.pts.slice();
    if (source.length>1 && D.distance(source[0],source.at(-1))<.05) source.pop();
    const [w,d,estimate]=sizes[b.kind] || [16,12,12];
    const h=b.h>0 ? b.h : estimate;
    if (source.length>=3 && Math.abs(ringArea(source))>1) return {ring:source,h,estimated:false};
    // The supplied rings collapse to a single perimeter vertex. Keep that
    // anchor and put an estimated street-facing volume behind the kerb.
    const p=source[0];
    let best=Infinity, angle=0, near=p, width=0;
    for (const {a,b:end,width:rw} of edges) {
      const t=D.fraction(p,a,end), x=a[0]+(end[0]-a[0])*t, z=a[1]+(end[1]-a[1])*t;
      const squared=(p[0]-x)**2+(p[1]-z)**2;
      if (squared>=best) continue;
      best=squared; near=[x,z]; width=rw; angle=Math.atan2(end[1]-a[1],end[0]-a[0]);
    }
    const c=Math.cos(angle), s=Math.sin(angle), side=(p[0]-near[0])*(-s)+(p[1]-near[1])*c < 0 ? -1 : 1;
    const move=Math.max(0,width/2+d/2+2.2-Math.sqrt(best));
    const x=p[0]-s*side*move, z=p[1]+c*side*move;
    const a=w/2, k=d/2, cut=Math.min(a,k)*.29;
    const ring=h<28 ? rectangle(x,z,w,d,angle) :
      plan(x,z,angle,[[-a+cut,-k],[a-cut,-k],[a,-k+cut],[a,k-cut],[a-cut,k],[-a+cut,k],[-a,k-cut],[-a,-k+cut]]);
    return {ring,h,x,z,w,d,angle,estimated:true};
  }
  function addBuildings(mesh,district,signs) {
    const edges=streetEdges(district.roads);
    district.blocks = district.buildings.filter(b => b.pts.length).map((b,i) => {
      const block=buildingPlan(b,edges), {ring,h,x,z,w,d,angle}=block;
      const color=b.kind==='train_station'?'#c5d6cb':stone[i%stone.length];
      const stepped=block.estimated && h>22 && b.kind!=='train_station';
      const cap=stepped?ring.map(([a,b])=>[x+(a-x)*.81,z+(b-z)*.81]):ring;
      solid(mesh,ring,.03,stepped?h-2.1:h,color,'#d7d1bf',h>4?MAT.brick:MAT.stone);
      if (stepped) solid(mesh,cap,h-2.1,h,'#b1bdb5','#d3d4c6');
      if (block.estimated && h>8) {
        const cornice=cap.map(([a,b]) => [x+(a-x)*1.025,z+(b-z)*1.025]);
        solid(mesh,cornice,h-.62,h,'#a1a8a0','#d9d7c9');
        if (h>18 && i%3===0) {
          const podium=ring.map(([a,b])=>[x+(a-x)*1.04,z+(b-z)*1.04]);
          solid(mesh,podium,0,3.6,'#788c88','#b1b7a9');
        }
        if (b.name_en==='Radio Television Hong Kong Broadcasting House') {
          mesh.beam([x,h,z],[x,h+9,z],.23,.09,5,'#ad6650');
          for (const y of [3,5.5,8]) mesh.box(x,h+y,z,2.8-(y/10),.11,.12,'#c9bdac');
        }
      }
      if (block.estimated && ['Shaw Tower','Radio Television Hong Kong Broadcasting House','Festival Walk','Kowloon Tong Station'].includes(b.name_en)) {
        const c=Math.cos(angle), s=Math.sin(angle), front=plan(x,z,angle,[[0,d/2+.19]])[0];
        const plaqueWidth=Math.min(12,w*.79), y=Math.min(6.5,h*.66);
        const station=b.kind==='train_station', ink=station?'#a14548':'#386b61';
        solid(mesh,rectangle(front[0],front[1],plaqueWidth,.45,angle),y-.9,y+.9,ink,ink);
        signs.push({center:[front[0]-s*.25,y,front[1]+c*.25],right:[c,0,s],
          width:plaqueWidth*.94,height:1.52,words:b.name+'|'+b.name_en});
        if (station) {
          const eave=plan(x,z,angle,[[0,d/2+.6]])[0];
          solid(mesh,rectangle(...eave,w*.85,2.1,angle),2.85,3.2,'#6d988e','#a6bcb2');
        }
      }
      return {...block,source:b};
    });
  }
  function tree(mesh,x,z,size,rng) {
    mesh.beam([x,0,z],[x,size*.54,z],size*.049,size*.025,5,'#756854');
    mesh.crown(x,size*.75,z,size*.41,size*.34,size*.38,rng()>.5?'#758f65':'#648a73',rng,MAT.leaf,6);
  }
  function backdrop(mesh) {
    // A painted ridge behind the mapped district. The near skyline is built
    // from the tagged building heights below.
    const rng=M.random(650), layers=[[-1240,160,'#839c97'],[-1040,114,'#779385']];
    for (const [z,h,color] of layers) {
      let previous;
      for (let x=-2700;x<=2700;x+=90) {
        const y=h+68*Math.cos(x*.0023)+39*Math.sin(x*.0054)+rng()*24;
        const edge=[[x,-2,z],[x,y,z+35*rng()]];
        if (previous) mesh.face([previous[0],edge[0],edge[1],previous[1]],color,MAT.distant,[0,0,1]);
        previous=edge;
      }
    }
  }
  function stopFurniture(mesh,signs,stop,i,route) {
    const pose=D.sample(route,stop.at), {x,z,yaw}=pose;
    const c=Math.cos(yaw), s=Math.sin(yaw);
    const point=(u,v)=>[x+c*u-s*v,z+s*u+c*v];
    const box=(u,v,w,d,y,h,col,mat) => {
      const [a,b]=point(u,v);
      solid(mesh,rectangle(a,b,w,d,yaw),y,y+h,col,col,mat);
    };
    // Bay paint follows the lane through the bend, including its centre mark.
    for (const lateral of [-1.43,1.43]) for (let j=-9;j<9;j+=3) {
      const stroke=[j,j+2].map(delta=>{
        const p=D.sample(route,stop.at+delta);
        return [p.x+Math.cos(p.yaw)*lateral,p.z+Math.sin(p.yaw)*lateral];
      });
      ribbon(mesh,stroke,.19,.165,'#ffc460');
    }
    ribbon(mesh,[point(-1.38,0),point(1.38,0)],.24,.17,'#ffd572');
    const curb=-(pose.road.width*.5-Math.min(3,pose.road.width*.24)+1.9);
    box(curb,0,2.7,7.2,.1,.18,'#c5ab87');
    for (const v of [-2.9,2.9]) box(curb-.7,v,.15,.15,.25,2.75,'#446c67');
    box(curb,0,2.8,7.3,2.95,.18,'#357766');
    box(curb,0,2.83,7.32,2.9,.10,'#ecbd73');
    box(curb-.6,0,.55,4.4,.63,.12,'#a98356');
    const [px,pz]=point(curb+1.05,3.7);
    mesh.beam([px,.15,pz],[px,3.45,pz],.075,.075,6,'#365e52');
    box(curb+1.05,3.7,1.12,.15,2.8,.77,'#f2dbac');
    const [sx,sz]=point(curb+1.05,3.79);
    signs.push({center:[sx,3.18,sz],right:[c,0,s],width:.98,height:.63,words:'小巴|'+String(i+1).padStart(2,'0'),ink:'#245546'});
    const [lx,lz]=point(curb-.65,1.1);
    // The approaching driver sees the actual stop name on the shelter fascia.
    box(curb,-2.95,2.75,.18,2.2,.73,'#27594f');
    const [nx,nz]=point(curb,-2.84);
    signs.push({center:[nx,2.57,nz],right:[c,0,s],width:2.62,height:.67,words:stop.name+'|'+stop.en});
    return [lx,lz];
  }
  function busMeshes() {
    const body=new Mesh(), door=new Mesh(), braking=new Mesh(), ivory='#f2e3b6', green='#26765c', ink='#233d42', glass='#477076';
    const box=(...args)=>body.box(...args);
    // The vehicle faces local -Z. Door and mirrors are on the kerb side.
    box(0,.023,0,2.15,.012,5.9,'#454743');
    body.frustum(0,.5,0,1.94,5.88,2.1,6.28,.38,ivory);
    box(0,1.24,0,2.11,.83,6.24,ivory);
    body.frustum(0,1.63,0,2.12,6.24,1.98,5.97,.88,ink);
    body.frustum(0,2.5,0,2.17,6.32,2.04,6.05,.28,green);
    body.frustum(0,2.78,-.04,2.04,6.05,1.74,5.68,.095,'#69a37d');
    box(0,2.88,.4,1.05,.12,1.25,'#c5c8ad');
    for (const side of [-1,1]) {
      box(side*1.061,1.32,0,.023,.12,6.15,green);
      box(side*1.064,1.19,0,.025,.038,6.12,'#b76b49');
      for (let j=0;j<6;j++) {
        if (side===-1 && j===1) continue;
        box(side*1.035,2.06,-2.46+j*.99,.055,.64,.88,j%2?'#56777a':glass);
        box(side*1.064,2.22,-2.46+j*.99,.025,.036,.88,'#b9c4ad');
      }
      for (const z of [-1.96,2.02]) {
        body.beam([side*.88,.447,z],[side*1.103,.447,z],.443,.443,12,'#253234');
        body.beam([side*1.11,.447,z],[side*1.122,.447,z],.23,.23,10,'#b8afa1');
      }
      box(side*1.13,2.19,-2.69,.21,.065,.08,'#2a4040');
      box(side*1.25,2.12,-2.69,.12,.25,.19,ink);
      box(side*.85,1.09,3.127,.21,.18,.04,'#be4b35');
      braking.box(side*.85,1.09,3.153,.24,.19,.02,'#ff5238',MAT.light);
      box(side*.85,1.24,3.127,.21,.08,.04,'#e9aa48');
      box(side*.77,1.12,-3.13,.35,.17,.035,'#f7ecc0',MAT.light);
    }
    box(0,2.025,3.075,1.84,.7,.075,glass);
    box(0,2.025,-3.075,1.85,.7,.06,'#4f7476');
    box(0,1.05,3.139,.66,.18,.035,'#eab651');
    box(0,.74,3.13,1.99,.12,.14,'#697777');
    box(0,1.43,-3.135,1.37,.13,.035,green);
    // Amber dot-matrix KT blind, legible in the chase camera.
    box(0,2.24,3.124,.9,.32,.03,ink);
    const letters=['1010111','1100010','1000010','1100010','1010010'];
    letters.forEach((line,row)=>[...line].forEach((lit,col)=>{
      if (lit==='1') box((col-3)*.085,2.34-row*.05,3.146,.064,.038,.014,'#ffcc70',MAT.light);
    }));
    door.box(-1.068,1.62,-1.47,.047,1.58,.96,green);
    door.box(-1.096,2.04,-1.47,.022,.68,.8,glass);
    door.box(-1.097,1.34,-1.47,.025,.55,.8,ivory);
    door.box(-1.113,1.62,-1.47,.021,1.48,.04,ink);
    braking.box(0,2.47,3.036,.49,.06,.025,'#ff5238',MAT.light);
    return [body.finish(),door.finish(),braking.finish()];
  }
  function create(district) {
    const mesh=new Mesh(), signs=[], rng=M.random(416), {route}=district;
    mesh.face([[-3400,0,-3100],[3400,0,-3100],[3400,0,3100],[-3400,0,3100]],'#a8b58e',MAT.grass,up);
    backdrop(mesh);
    for (const a of district.areas) {
      const [x,z]=a.pts[0], pitch=a.kind==='pitch', pool=a.kind==='swimming_pool';
      const ring=rectangle(x,z,pitch?24:pool?12:22,pitch?40:pool?21:26,0);
      roof(mesh,ring,.024,pool?'#83b1b1':pitch?'#82a183':'#8eaa7a');
    }
    roadsAndTracks(mesh,district);
    const casterStart=mesh.vertexCount;
    addBuildings(mesh,district,signs);
    const lamps=route.stops.map((stop,i)=>stopFurniture(mesh,signs,stop,i,route));
    // One bilingual blade before each change of street along the service.
    for (let i=1;i<route.points.length;i++) {
      const next=route.points[i].road;
      if (route.points[i-1].road.name_en===next.name_en) continue;
      const p=D.sample(route,route.points[i].at-7), c=Math.cos(p.yaw), s=Math.sin(p.yaw);
      const k=p.road.width*.5-Math.min(3,p.road.width*.24)+2;
      const x=p.x-k*c, z=p.z-k*s;
      mesh.beam([x,.1,z],[x,2.95,z],.052,.052,6,'#687e74');
      solid(mesh,rectangle(x,z,2.45,.09,p.yaw),2.44,2.99,'#33433d','#33433d');
      solid(mesh,rectangle(x,z,2.39,.10,p.yaw),2.47,2.96,'#f7f4e8','#f7f4e8');
      signs.push({center:[x-.058*s,2.715,z+.058*c],right:[c,0,s],width:2.31,height:.46,words:next.name+'|'+next.name_en,style:'street'});
    }
    for (const a of district.areas.filter(a=>['park','garden','playground'].includes(a.kind))) {
      const [x,z]=a.pts[0];
      for (let i=0;i<4;i++) tree(mesh,x+(rng()-.5)*16,z+(rng()-.5)*18,5+rng()*3,rng);
    }
    for (let at=22;at<route.length;at+=25) {
      if (route.stops.some(stop=>Math.abs(stop.at-at)<13)) continue;
      const p=D.sample(route,at), c=Math.cos(p.yaw), s=Math.sin(p.yaw);
      const k=-(p.road.width*.5-Math.min(3,p.road.width*.24)+2.25), x=p.x+k*c, z=p.z+k*s;
      if (Math.round(at/25)%3) { tree(mesh,x,z,5+rng()*2.8,rng); continue; }
      mesh.beam([x,.1,z],[x,6,z],.105,.065,6,'#758581');
      mesh.beam([x,5.8,z],[x+c*1.25,6,z+s*1.25],.06,.06,5,'#758581');
      mesh.box(x+c*1.25,5.98,z+s*1.25,.65,.14,.33,'#f1c479',MAT.light);
      if (lamps.length<12) lamps.push([x,z]);
    }
    const start=D.sample(route,0), yaw=start.yaw, c=Math.cos(yaw), s=Math.sin(yaw);
    const sx=start.x-5.3*c-5*s, sz=start.z-5.3*s+5*c;
    solid(mesh,rectangle(sx,sz,5,.24,yaw),2.2,3.5,'#93474a','#954d50');
    for (const k of [-2.1,2.1]) mesh.beam([sx+c*k,0,sz+s*k],[sx+c*k,2.25,sz+s*k],.11,.11,6,'#728483');
    signs.push({center:[sx-.15*s,2.87,sz+.15*c],right:[c,0,s],width:4.7,height:1.13,words:'九龍塘站|Kowloon Tong Station'});
    return {id:'minibus',vertices:mesh.finish(), casterStart, signs, lamps, models:busMeshes(), far:3300,
      shadowBounds:{west:-740,east:890,north:-740,south:590}};
  }
  return {create,buildingPlan,ringArea};
});
